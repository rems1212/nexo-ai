import express from "express"
import { platform } from "node:os"
import path from "node:path"
import { mkdtemp, rm, writeFile, readFile, realpath, lstat, unlink, rename } from "node:fs/promises"
import { tmpdir } from "node:os"
import { spawn } from "node:child_process"
import screenshot from "screenshot-desktop"
import robotjs from "@jitsi/robotjs"
import { activeWindow } from "active-win"
import { classifyAction } from "./risk.js"
import { editFile } from "./fileEdit.js"

const router=express.Router()
const runs=new Map()
const allowedFilesRoot=path.resolve(process.env.ALLOWED_FILES_ROOT||path.join(process.env.USERPROFILE||process.env.HOME||tmpdir(),"Documents"))
let currentRun=null
let inputLocked=false
let emergencyAbort=false

const send=(res,event)=>res.write(`data: ${JSON.stringify(event)}\n\n`)
const wait=(ms)=>new Promise(resolve=>setTimeout(resolve,ms))
const runCommand=(command,args)=>new Promise(resolve=>{
 const child=spawn(command,args,{shell:false,windowsHide:true})
 let stdout="",stderr=""
 child.stdout.on("data",chunk=>stdout+=chunk)
 child.stderr.on("data",chunk=>stderr+=chunk)
 child.on("error",()=>resolve({ok:false,error:`${command} is not available`,stdout,stderr}))
 child.on("close",code=>resolve({ok:code===0,stdout,stderr,error:code===0?null:stderr||`Exit code ${code}`}))
})

const displayFor=async(screen)=>{
 const displays=await screenshot.listDisplays()
 const selected=screen===undefined
  ? displays.find(item=>item.primary)||displays[0]
  : displays.find(item=>String(item.id)===String(screen))||displays[0]
 return selected||{id:screen||0,width:robotjs.getScreenSize().width,height:robotjs.getScreenSize().height,dpiScale:1,left:0,top:0}
}

const captureFrame=async(screen)=>{
 const display=await displayFor(screen)
 const buffer=await screenshot({format:"png",screen:display.id,filename:""})
 const active=await activeWindow().catch(()=>undefined)
 const width=display.width||active?.bounds?.width||robotjs.getScreenSize().width
 const height=display.height||active?.bounds?.height||robotjs.getScreenSize().height
 return {
  image:buffer.toString("base64"),
  mime:"image/png",
  width,height,
  display,
  activeWindow:active?{
   title:active.title,
   id:active.id,
   bounds:active.bounds,
   owner:active.owner,
   platform:active.platform,
   url:active.url
  }:null,
  os:platform(),
  coordinateScale:{x:display.dpiScale||1,y:display.dpiScale||1},
  normalizedBounds:{
   left:display.left??display.offsetX??0,
   top:display.top??display.offsetY??0,
   width,height
  }
 }
}

const normalizePoint=(point,display,coordinateSpace="screen")=>{
 const scale=coordinateSpace==="logical"?(display.dpiScale||1):1
 const left=display.left??display.offsetX??0
 const top=display.top??display.offsetY??0
 return {x:Math.round(left+Number(point.x)*scale),y:Math.round(top+Number(point.y)*scale)}
}

const act=async(action)=>{
 if(inputLocked) throw new Error("Desktop input is locked. Unlock after emergency stop.")
 const params=action.params||{}
 const display=await displayFor(params.screen)
 const point=normalizePoint(params,display,params.coordinateSpace||"screen")
 if(action.action==="move") robotjs.moveMouse(point.x,point.y)
 else if(action.action==="click"){robotjs.moveMouse(point.x,point.y);robotjs.mouseClick(params.button||"left",false)}
 else if(action.action==="double_click"){robotjs.moveMouse(point.x,point.y);robotjs.mouseClick(params.button||"left",true)}
 else if(action.action==="right_click"){robotjs.moveMouse(point.x,point.y);robotjs.mouseClick("right",false)}
 else if(action.action==="drag"){
  const start=normalizePoint(params.start||params,display,params.coordinateSpace||"screen")
  const end=normalizePoint(params.end||params.to||params,display,params.coordinateSpace||"screen")
  robotjs.moveMouse(start.x,start.y)
  robotjs.mouseToggle("down",params.button||"left")
  robotjs.moveMouseSmooth(end.x,end.y,params.speed||5)
  robotjs.mouseToggle("up",params.button||"left")
 }else if(action.action==="scroll") robotjs.scrollMouse(Number(params.x||0),Number(params.y||0))
 else if(action.action==="type") robotjs.typeString(String(params.text||""))
 else if(action.action==="key_combo"){
  const parts=String(params.combo||"").split("+").map(item=>item.trim()).filter(Boolean)
  const key=parts.pop()
  robotjs.keyTap(key,parts)
 }else throw new Error("Unsupported desktop action.")
 return {ok:true,action:action.action,point}
}

const classify=(action)=>{
 const params=action.params||{}
 const classification=classifyAction(action.action,params.target||params.text||"",params.combo||"")
 return classification
}

const assertApproved=(action,approved,mode,sessionApproval)=>{
 const classification=classify(action)
 if(classification.risk==="blocked") throw Object.assign(new Error(classification.reason),{status:403,risk:"blocked"})
 const requiresApproval=mode==="strict"||classification.risk==="high"||(classification.risk==="medium"&&!sessionApproval)
 if(requiresApproval&&!approved) throw Object.assign(new Error("Explicit approval required."),{status:428,risk:classification.risk})
 if(mode==="assisted"&&classification.risk==="low"&&sessionApproval) return classification
 return classification
}

router.get("/observe",async(req,res)=>{
 try{
  const frame=await captureFrame(req.query.screen)
  res.json({ok:true,...frame})
 }catch(error){res.status(500).json({error:error.message||"Could not capture desktop."})}
})

router.post("/act",async(req,res)=>{
 try{
  const action={action:req.body?.action,params:req.body?.params||{}}
  const classification=assertApproved(action,req.body?.approved===true,req.body?.mode||"strict",req.body?.sessionApproval===true)
  const result=await act(action)
  res.json({ok:true,risk:classification.risk,...result})
 }catch(error){res.status(error.status||500).json({error:error.message,risk:error.risk||"unknown"})}
})

router.post("/window",async(req,res)=>{
 const action=req.body?.action
 const windowId=req.body?.windowId
 const title=req.body?.title||""
 const owner=req.body?.owner||""
 const bounds=req.body?.bounds||{}
 if(!["focus","activate","restore","resize"].includes(action)) return res.status(400).json({error:"Unsupported window action."})
 let command=""
 if(platform()==="win32"){
  const hwnd=Number(windowId||0)
  const show=action==="restore"?"9":"5"
  const resize=action==="resize"?`MoveWindow([IntPtr]${hwnd},${Number(bounds.x||0)},${Number(bounds.y||0)},${Number(bounds.width||800)},${Number(bounds.height||600)},$true)`: ""
  command=`Add-Type @'\nusing System;using System.Runtime.InteropServices;public class NexoWin{[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr hWnd);[DllImport("user32.dll")]public static extern bool ShowWindowAsync(IntPtr hWnd,int nCmdShow);[DllImport("user32.dll")]public static extern bool MoveWindow(IntPtr hWnd,int X,int Y,int nWidth,int nHeight,bool bRepaint);}\n'@;${resize};[NexoWin]::ShowWindowAsync([IntPtr]${hwnd},${show});[NexoWin]::SetForegroundWindow([IntPtr]${hwnd})`
 }else if(platform()==="darwin"){
  const processName=owner.replace(/["\\\\]/g,"")
  command=`osascript -e 'tell application "System Events" to set frontmost of process "${processName}" to true'`
  if(action==="restore") command=`osascript -e 'tell application "System Events" to tell process "${processName}" to set value of attribute "AXMinimized" of window 1 to false'`
  if(action==="resize") command=`osascript -e 'tell application "System Events" to tell process "${processName}" to set size of window 1 to {${Number(bounds.width||800)},${Number(bounds.height||600)}}'`
 }else{
  const id=String(windowId||"")
  command=`wmctrl -ia ${id}`
  if(action==="restore") command=`wmctrl -ir ${id} -b remove,maximized_vert,maximized_horz`
  if(action==="resize") command=`wmctrl -ir ${id} -e 0,${Number(bounds.x||0)},${Number(bounds.y||0)},${Number(bounds.width||800)},${Number(bounds.height||600)}`
 }
 const result=platform()==="win32"
  ? await runCommand("powershell.exe",["-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-Command",command])
  : await runCommand("/bin/bash",["-lc",command])
 if(!result.ok) return res.status(500).json({error:result.error||"Window control failed."})
 res.json({ok:true,action,title,owner})
})

router.post("/ground",async(req,res)=>{
 const mode=req.body?.mode
 if(mode==="ocr"){
  const frame=await captureFrame(req.body?.screen)
  const dir=await mkdtemp(path.join(tmpdir(),"nexo-ocr-"))
  try{
   const input=path.join(dir,"screen.png")
   await writeFile(input,Buffer.from(frame.image,"base64"))
   const result=await runCommand("tesseract",[input,"stdout","-l","eng"])
   if(!result.ok) return res.status(501).json({error:"OCR unavailable. Install tesseract or use raw coordinates."})
   return res.json({ok:true,mode:"ocr",text:result.stdout,frame})
  }finally{await rm(dir,{recursive:true,force:true})}
 }
 if(mode==="ui-tree"){
  if(platform()!=="win32") return res.status(501).json({error:"UI-tree grounding is currently available on Windows only."})
  const active=await activeWindow().catch(()=>undefined)
  const script=`Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes; $root=[System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]${Number(active?.id||0)}); if($null -eq $root){Write-Output '[]'; exit}; $nodes=$root.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition); $out=@(); foreach($n in $nodes){$r=$n.Current.BoundingRectangle; $out+=@{name=$n.Current.Name;control=$n.Current.ControlType.ProgrammaticName;automationId=$n.Current.AutomationId;x=$r.X;y=$r.Y;width=$r.Width;height=$r.Height}}; ConvertTo-Json -InputObject @($out) -Compress`
  const result=await runCommand("powershell.exe",["-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-Command",script])
  if(!result.ok) return res.status(500).json({error:result.error||"UI-tree grounding failed."})
  let nodes=[]
  try{nodes=JSON.parse(result.stdout||"[]")}catch{}
  return res.json({ok:true,mode:"ui-tree",nodes})
 }
 return res.status(400).json({error:"mode must be ocr or ui-tree."})
})

router.post("/file-edit",async(req,res)=>{
 const target=typeof req.body?.target==="string"?req.body.target.trim(): ""
 const instruction=typeof req.body?.instruction==="string"?req.body.instruction.trim(): ""
 if(req.body?.approved!==true) return res.status(428).json({error:"Explicit approval is required for in-place local file editing."})
 if(!target||!instruction) return res.status(400).json({error:"target and instruction are required."})
 try{
  const root=await realpath(allowedFilesRoot)
  if(target.split(/[\\/]+/).includes("..")) return res.status(403).json({error:"Parent traversal is not allowed."})
  const requested=path.resolve(root,target)
  const relative=path.relative(root,requested)
  if(relative.startsWith("..")||path.isAbsolute(relative)) return res.status(403).json({error:"Target is outside ALLOWED_FILES_ROOT."})
  const stats=await lstat(requested)
  if(stats.isSymbolicLink()) return res.status(403).json({error:"Symbolic links are not allowed."})
  const resolved=await realpath(requested)
  const resolvedRelative=path.relative(root,resolved)
  if(resolvedRelative.startsWith("..")||path.isAbsolute(resolvedRelative)) return res.status(403).json({error:"Target resolves outside ALLOWED_FILES_ROOT."})
  const original=await readFile(resolved)
  const name=path.basename(resolved)
  const edited=await editFile({originalname:name,mimetype:"",buffer:original},instruction)
  const temp=`${resolved}.nexo-edit-${Date.now()}`
  await writeFile(temp,edited.buffer)
  await unlink(resolved)
  await rename(temp,resolved)
  res.json({ok:true,target,name,editedName:edited.name})
 }catch(error){res.status(error.code==="ENOENT"?404:400).json({error:error.message||"Local file edit failed."})}
})

router.post("/stop",(_req,res)=>{
 emergencyAbort=true
 inputLocked=true
 currentRun?.abort?.()
 res.json({ok:true,inputLocked:true})
})

router.post("/unlock",(_req,res)=>{
 emergencyAbort=false
 inputLocked=false
 res.json({ok:true,inputLocked:false})
})

router.post("/task/:id/approve",(req,res)=>{
 const run=runs.get(req.params.id)
 if(!run) return res.status(404).json({error:"Task run not found."})
 run.approve?.(req.body?.approved===true,req.body?.edit||{})
 res.json({ok:true})
})

router.post("/task",async(req,res)=>{
 const goal=String(req.body?.goal||"").trim()
 if(!goal) return res.status(400).json({error:"goal is required."})
 const maxSteps=Math.min(12,Math.max(1,Number(req.body?.maxSteps||6)))
 const stepTimeoutMs=Math.min(30000,Math.max(3000,Number(req.body?.stepTimeoutMs||12000)))
 const mode=req.body?.mode==="assisted"?"assisted":"strict"
 const sessionApproval=req.body?.sessionApproval===true
 const runId=`desktop-${Date.now()}-${Math.random().toString(36).slice(2,8)}`
 const run={abort:false,approve:null}
 runs.set(runId,run)
 currentRun=run
 res.setHeader("Content-Type","text/event-stream")
 res.setHeader("Cache-Control","no-cache")
 res.setHeader("Connection","keep-alive")
 res.flushHeaders()
 send(res,{type:"run",runId,goal,maxSteps,mode})
 const abortPromise=new Promise(resolve=>run.abort=()=>resolve(false))
 const approvePromise=()=>new Promise(resolve=>run.approve=(approved,edit)=>resolve({approved,edit}))
 const propose=async(frame,verify=false)=>{
  const apiKey=process.env.GROQ_API_KEY
  if(!apiKey) throw new Error("GROQ_API_KEY is required for vision-action loop.")
  const prompt=verify
   ? `Verify whether the previous action completed the goal. Return JSON: {"verified":boolean,"done":boolean,"reason":string}. Goal: ${goal}`
   : `Goal: ${goal}. Propose one single next desktop action. Return JSON only: {"done":boolean,"action":"move|click|double_click|right_click|drag|scroll|type|key_combo","params":{},"reason":string}. Coordinates are raw screenshot pixels.`
  const response=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{Authorization:`Bearer ${apiKey}`,"Content-Type":"application/json"},body:JSON.stringify({model:"qwen/qwen3.8-27b",temperature:0.1,response_format:{type:"json_object"},messages:[{role:"system",content:"Return valid JSON only."},{role:"user",content:[{type:"text",text:prompt},{type:"image_url",image_url:{url:`data:image/png;base64,${frame.image}`}}]}]})})
  if(!response.ok) throw new Error(`Vision proposal failed (${response.status}).`)
  const data=await response.json()
  return JSON.parse(data.choices?.[0]?.message?.content||"{}")
 }
 try{
  for(let step=1;step<=maxSteps;step++){
   if(emergencyAbort||run.abort) throw new Error("Emergency stop activated.")
   send(res,{type:"status",step,status:"capturing"})
   const frame=await Promise.race([captureFrame(req.body?.screen),wait(stepTimeoutMs).then(()=>{throw new Error("Capture timeout.")})])
   send(res,{type:"frame",step,image:frame.image,mime:frame.mime,activeWindow:frame.activeWindow,coordinateScale:frame.coordinateScale})
   send(res,{type:"status",step,status:"proposing"})
   const proposal=await Promise.race([propose(frame),wait(stepTimeoutMs).then(()=>{throw new Error("Vision proposal timeout.")})])
   if(proposal.done){send(res,{type:"done",step,reason:proposal.reason||"Goal completed."});break}
   const action={action:proposal.action,params:proposal.params||{}}
   const classification=classify(action)
   const requiresApproval=mode==="strict"||classification.risk==="high"||(classification.risk==="medium"&&!sessionApproval)
   if(classification.risk==="blocked") throw new Error(classification.reason)
   if(requiresApproval){
    send(res,{type:"approval_required",runId,step,action,classification,reason:proposal.reason})
    const decision=await Promise.race([approvePromise(),wait(stepTimeoutMs).then(()=>({approved:false,edit:{}})),abortPromise])
    if(decision===false) throw new Error("Emergency stop activated.")
    if(!decision.approved) throw new Error("Action cancelled.")
    if(decision.edit?.params) action.params={...action.params,...decision.edit.params}
   }
   send(res,{type:"status",step,status:"executing",action})
   await Promise.race([act(action),wait(stepTimeoutMs).then(()=>{throw new Error("Action timeout.")})])
   send(res,{type:"status",step,status:"verifying"})
   const post=await Promise.race([captureFrame(req.body?.screen),wait(stepTimeoutMs).then(()=>{throw new Error("Post-screenshot timeout.")})])
   send(res,{type:"frame",step,image:post.image,mime:post.mime,phase:"post",activeWindow:post.activeWindow})
   const verify=await Promise.race([propose(post,true),wait(stepTimeoutMs).then(()=>({verified:false,done:false,reason:"Verification timeout."}))])
   send(res,{type:"verify",step,...verify})
   if(verify.done){send(res,{type:"done",step,reason:verify.reason||"Goal completed."});break}
   if(step===maxSteps) send(res,{type:"done",step,reason:"Step limit reached.",limitReached:true})
  }
 }catch(error){send(res,{type:"error",message:error.message||"Desktop task failed."})}
 finally{runs.delete(runId);if(currentRun===run)currentRun=null;res.end()}
})

export default router
