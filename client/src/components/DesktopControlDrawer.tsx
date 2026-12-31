import { useEffect, useRef, useState } from "react"
import { executeOnLocalAgent, LocalAgentError } from "../services/localAgent"
import LocalFilePickerModal from "./LocalFilePickerModal"

const LOCAL_AGENT_URL=import.meta.env.VITE_LOCAL_AGENT_URL||"http://127.0.0.1:4789"
const TOKEN=import.meta.env.VITE_LOCAL_AGENT_TOKEN||""
const headers=()=>({"x-agent-token":TOKEN,"Content-Type":"application/json"})

interface Props{onClose:()=>void}
interface LogItem{time:string;message:string;kind:string}

export default function DesktopControlDrawer({onClose}:Props){
 const [frame,setFrame]=useState("")
 const [active,setActive]=useState<any>(null)
 const [logs,setLogs]=useState<LogItem[]>([])
 const [goal,setGoal]=useState("")
 const [mode,setMode]=useState<"strict"|"assisted">("strict")
 const [sessionApproval,setSessionApproval]=useState(false)
 const [running,setRunning]=useState(false)
 const [approval,setApproval]=useState<any>(null)
 const [editCoords,setEditCoords]=useState(false)
 const [editCommand,setEditCommand]=useState(false)
 const [localPickerOpen,setLocalPickerOpen]=useState(false)
 const [x,setX]=useState("0")
 const [y,setY]=useState("0")
 const [command,setCommand]=useState("")
 const [runId,setRunId]=useState("")
 const streamAbort=useRef<AbortController|null>(null)
 const addLog=(message:string,kind="status")=>setLogs(prev=>[{time:new Date().toLocaleTimeString(),message,kind},...prev].slice(0,80))

 const observe=async()=>{
  try{
   const res=await fetch(`${LOCAL_AGENT_URL}/desktop/observe`,{headers:{"x-agent-token":TOKEN}})
   const data=await res.json()
   if(!res.ok) throw new Error(data.error||"Observe failed.")
   setFrame(data.image||"")
   setActive(data.activeWindow)
   addLog(`Observed ${data.activeWindow?.title||"desktop"}`,"status")
  }catch(error){addLog(error instanceof Error?error.message:"Observe failed.","error")}
 }

 useEffect(()=>{observe();const timer=window.setInterval(observe,2500);return()=>window.clearInterval(timer)},[])

 const emergencyStop=async()=>{
  streamAbort.current?.abort()
  setRunning(false)
  try{await fetch(`${LOCAL_AGENT_URL}/desktop/stop`,{method:"POST",headers:headers()});addLog("Emergency stop activated. Input locked.","error")}catch{addLog("Emergency stop request failed.","error")}
 }

 const unlock=async()=>{
  try{await fetch(`${LOCAL_AGENT_URL}/desktop/unlock`,{method:"POST",headers:headers()});addLog("Desktop input unlocked.","status")}catch{addLog("Unlock failed.","error")}
 }

 const approve=(approved:boolean,edit:any={})=>{
  if(!runId)return
  fetch(`${LOCAL_AGENT_URL}/desktop/task/${runId}/approve`,{method:"POST",headers:headers(),body:JSON.stringify({approved,edit})}).then(()=>{
   setApproval(null)
   addLog(approved?"Action approved":"Action cancelled",approved?"status":"error")
  })
 }

 const editCommandForApproval=()=>{
  const action=approval?.action
  if(action?.action==="type") setCommand(String(action.params?.text||""))
  else if(action?.action==="key_combo") setCommand(String(action.params?.combo||""))
  else setCommand(String(approval?.action?.params?.command||""))
  setEditCommand(!editCommand)
 }

 const approvalEdit=()=>{
  if(editCoords) return {params:{x:Number(x),y:Number(y)}}
  if(editCommand){
   const action=approval?.action?.action
   if(action==="type") return {params:{text:command}}
   if(action==="key_combo") return {params:{combo:command}}
   return {params:{command}}
  }
  return {}
 }

 const windowControl=async(action:string)=>{
  try{
   const res=await fetch(`${LOCAL_AGENT_URL}/desktop/window`,{method:"POST",headers:headers(),body:JSON.stringify({action,windowId:active?.id,title:active?.title,owner:active?.owner?.name,bounds:active?.bounds})})
   const data=await res.json()
   if(!res.ok)throw new Error(data.error||"Window control failed.")
   addLog(`${action} window: ${active?.title||"active"}`,"action")
  }catch(error){addLog(error instanceof Error?error.message:"Window control failed.","error")}
 }

 const grounding=async(mode:"ocr"|"ui-tree")=>{
  try{
   const res=await fetch(`${LOCAL_AGENT_URL}/desktop/ground`,{method:"POST",headers:headers(),body:JSON.stringify({mode})})
   const data=await res.json()
   if(!res.ok)throw new Error(data.error||"Grounding failed.")
   addLog(`${mode} grounding: ${mode==="ocr"?data.text?.slice(0,80):`${data.nodes?.length||0} UI nodes`}`,"action")
  }catch(error){addLog(error instanceof Error?error.message:"Grounding failed.","error")}
 }

 const startTask=async()=>{
  if(!goal.trim())return
  streamAbort.current?.abort()
  const controller=new AbortController()
  streamAbort.current=controller
  setRunning(true)
  setApproval(null)
  addLog(`Starting: ${goal}`,"status")
  try{
   const res=await fetch(`${LOCAL_AGENT_URL}/desktop/task`,{method:"POST",headers:headers(),signal:controller.signal,body:JSON.stringify({goal,maxSteps:6,stepTimeoutMs:12000,mode,sessionApproval})})
   if(!res.ok) throw new Error("Desktop task could not start.")
   const reader=res.body?.getReader()
   const decoder=new TextDecoder()
   let buffer=""
   while(reader){
    const {done,value}=await reader.read()
    if(done)break
    buffer+=decoder.decode(value,{stream:true})
    let end=buffer.indexOf("\n\n")
    while(end!==-1){
     const frameText=buffer.slice(0,end)
     buffer=buffer.slice(end+2)
     const line=frameText.split("\n").find(item=>item.startsWith("data:"))
     if(line){
      const event=JSON.parse(line.slice(5).trim())
      if(event.type==="run")setRunId(event.runId)
      if(event.type==="frame"&&event.image)setFrame(event.image)
      if(event.type==="status")addLog(`${event.status}${event.action?` ${event.action.action}`:""}`,event.status==="executing"?"action":"status")
      if(event.type==="approval_required"){setApproval(event);setRunId(event.runId||runId);setX(String(event.action?.params?.x||0));setY(String(event.action?.params?.y||0))}
      if(event.type==="done"){setRunning(false);addLog(event.reason||"Task completed.","status")}
      if(event.type==="error"){setRunning(false);addLog(event.message,"error")}
     }
     end=buffer.indexOf("\n\n")
    }
   }
  }catch(error){if(error instanceof Error&&error.name==="AbortError")return;setRunning(false);addLog(error instanceof Error?error.message:"Task failed.","error")}
 }

 const runCommand=async()=>{
  if(!command.trim())return
  try{
   const result=await executeOnLocalAgent(command,"")
   addLog(`Command exit ${result.exitCode}: ${result.stdout||result.stderr||"completed"}`,"action")
  }catch(error){addLog(error instanceof LocalAgentError?error.message:"Command failed.","error")}
 }

 const editLocalFile=async(match:any)=>{
  setLocalPickerOpen(false)
  const instruction=window.prompt(`Edit ${match.name}\nExamples: rotate 90, resize 1200x800, grayscale, delete page 2, add text "Approved"`)
  if(!instruction)return
   if(!window.confirm(`Edit original local file in-place?\n\n${match.relativePath}\n\nInstruction: ${instruction}`))return
  try{
   const res=await fetch(`${LOCAL_AGENT_URL}/desktop/file-edit`,{method:"POST",headers:headers(),body:JSON.stringify({target:match.relativePath,instruction,approved:true})})
   const data=await res.json()
   if(!res.ok)throw new Error(data.error||"Local file edit failed.")
   addLog(`Edited local file: ${match.name}`,"action")
  }catch(error){addLog(error instanceof Error?error.message:"Local file edit failed.","error")}
 }

 return <aside className="desktop-control-drawer">
  <div className="artifact-canvas-head"><div><span>DESKTOP CONTROL</span><strong>Live computer automation</strong></div><button onClick={onClose}>Close</button></div>
  <div className="desktop-mode"><label>Mode<select value={mode} onChange={e=>setMode(e.target.value as any)}><option value="strict">Strict</option><option value="assisted">Assisted</option></select></label><label><input type="checkbox" checked={sessionApproval} onChange={e=>setSessionApproval(e.target.checked)} />Allow low-risk actions for this session</label></div>
  <div className="desktop-preview">{frame?<img src={`data:image/png;base64,${frame}`} alt="Live desktop preview"/>:<p>Live frame unavailable.</p>}<small>{active?.title||"No active window"}</small></div>
  <div className="desktop-task"><input value={goal} onChange={e=>setGoal(e.target.value)} placeholder="Goal: organize Downloads..." /><button onClick={startTask} disabled={running||!goal.trim()}>{running?"Running...":"Start vision loop"}</button></div>
  <div className="desktop-command"><input value={command} onChange={e=>setCommand(e.target.value)} placeholder="Cross-platform shell command (current OS only)" /><button onClick={runCommand}>Approve & run command</button></div>
  <div className="desktop-actions"><button onClick={()=>setLocalPickerOpen(true)}>Edit local file in-place</button></div>
  {approval&&<div className="desktop-approval"><strong>Approval required</strong><p>{approval.reason}</p><pre>{JSON.stringify(approval.action,null,2)}</pre>{editCoords&&<div><input value={x} onChange={e=>setX(e.target.value)} placeholder="x"/><input value={y} onChange={e=>setY(e.target.value)} placeholder="y"/></div>}{editCommand&&<div><input value={command} onChange={e=>setCommand(e.target.value)} placeholder="Edit command"/></div>}<div><button onClick={()=>approve(true,approvalEdit())}>Approve</button><button onClick={()=>setEditCoords(!editCoords)}>Edit coords</button><button onClick={editCommandForApproval}>Edit command</button><button onClick={()=>approve(false)}>Cancel</button><button onClick={emergencyStop}>Stop</button></div></div>}
  <div className="desktop-actions"><button onClick={()=>windowControl("focus")}>Focus</button><button onClick={()=>windowControl("activate")}>Activate</button><button onClick={()=>windowControl("restore")}>Restore</button><button onClick={()=>windowControl("resize")}>Resize</button><button onClick={()=>grounding("ocr")}>OCR grounding</button><button onClick={()=>grounding("ui-tree")}>UI-tree grounding</button></div>
  <div className="desktop-actions"><button onClick={emergencyStop}>Emergency Stop</button><button onClick={unlock}>Unlock input</button><button onClick={observe}>Refresh frame</button></div>
  <div className="desktop-log"><strong>Action log</strong>{logs.map((item,index)=><div key={`${item.time}-${index}`} className={item.kind}><small>{item.time}</small><span>{item.message}</span></div>)}</div>
  {localPickerOpen&&<LocalFilePickerModal initialQuery="" onClose={()=>setLocalPickerOpen(false)} onPick={editLocalFile}/>}
 </aside>
}
