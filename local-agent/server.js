import "dotenv/config"
import express from "express"
import cors from "cors"
import { constants as fsConstants } from "node:fs"
import { access, appendFile, lstat, mkdir, readFile, readdir, realpath } from "node:fs/promises"
import { spawn } from "node:child_process"
import { homedir, platform } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { getPlatformAdapter } from "./adapters/platform.js"
import desktopRouter from "./desktop/router.js"

const app = express()
const { name: adapterName, adapter: osAdapter } = getPlatformAdapter()
const agentVersion = "1.0.0"
const agentPort = Number(process.env.AGENT_PORT || 4789)
const agentToken = process.env.AGENT_TOKEN
const agentDir = path.dirname(fileURLToPath(import.meta.url))
const auditLogPath = path.join(agentDir, "logs", "actions.log")
const allowedFilesRoot = path.resolve(process.env.ALLOWED_FILES_ROOT || path.join(homedir(), "Documents"))
const allowedOrigins = new Set([
  "http://localhost:5173",
  "http://127.0.0.1:5173"
])

const blockedCommandPatterns=[
 /\brm\s+-rf\s+\/(?:\s|$)/i,
 /\brm\s+-rf\s+~(?:\/|\s|$)/i,
 /\brm\s+-rf\s+\*(?:\s|$)/i,
 /\b(?:del|rd)\s+\/s\s+\/q\s+[a-z]:\\(?:\s|$)/i,
 /\bformat\s+[a-z]:/i,
 /\bdiskpart\b/i,
 /\bmkfs\b/i,
 /\bdd\s+if=/i,
 /\bchmod\s+-R\s+777\s+\/(?:\s|$)/i,
 /\b(?:shutdown|reboot|halt|poweroff)\b/i,
 /\b(?:Stop-Computer|Restart-Computer)\b/i,
 /\bRemove-Item\s+-Recurse\s+C:\\/i,
 /\bcurl\b.*\|\s*(?:ba)?sh\b/i,
 /\bwget\b.*\|\s*(?:ba)?sh\b/i
]

const isBlockedCommand=(command)=>blockedCommandPatterns.some(pattern=>pattern.test(command))

if (!agentToken) {
  throw new Error("AGENT_TOKEN is required. Copy .env.example to .env and set a strong token.")
}

if (!Number.isInteger(agentPort) || agentPort < 1 || agentPort > 65535) {
  throw new Error("AGENT_PORT must be a valid TCP port.")
}

app.disable("x-powered-by")
app.set("trust proxy", false)
app.use(express.json({ limit: "8mb" }))
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true)
      return
    }
    callback(null, false)
  },
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type", "x-agent-token"],
  optionsSuccessStatus: 204
}))

const audit = async ({ kind, target, status, error = null, origin = null }) => {
  await mkdir(path.dirname(auditLogPath), { recursive: true })
  const entry = JSON.stringify({
    timestamp: new Date().toISOString(),
    kind: kind || null,
    target: target || null,
    status,
    error,
    origin
  })
  await appendFile(auditLogPath, `${entry}\n`, { encoding: "utf8" })
}

const isInsideRoot = (target, root) => {
  const relative = path.relative(root, target)
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}

const requireAgentToken = (req, res, next) => {
  const supplied = req.get("x-agent-token")
  if (!supplied || supplied !== agentToken) {
    return res.status(401).json({ error: "Unauthorized." })
  }
  next()
}

app.use(requireAgentToken)
app.use("/desktop",desktopRouter)

app.get("/health", (_req, res) => {
  res.json({ ok: true, platform: platform(), agentVersion })
})

app.get("/audit", async (req,res)=>{
 const limit=Math.min(100,Math.max(1,Number(req.query.limit)||25))
 try{
  const content=await readFile(auditLogPath,"utf8")
  const entries=content.split(/\r?\n/).filter(Boolean).slice(-limit).map(line=>{
   try{return JSON.parse(line)}catch{return null}
  }).filter(Boolean).reverse()
  res.json({ok:true,adapter:adapterName,entries})
 }catch(error){
  if(error.code==="ENOENT") return res.json({ok:true,adapter:adapterName,entries:[]})
  res.status(500).json({error:"Could not read audit logs."})
 }
})

app.post("/execute", async (req,res)=>{
 const command=typeof req.body?.command==="string" ? req.body.command.trim() : ""
 const cwd=typeof req.body?.cwd==="string" ? req.body.cwd.trim() : ""
 const origin=req.get("origin") || null
 if(req.body?.approved!==true){
  await audit({kind:"execute",target:command.slice(0,120),status:428,error:"Explicit approval required.",origin})
  return res.status(428).json({error:"Explicit per-command approval is required."})
 }
 if(!command){
  await audit({kind:"execute",target:"",status:400,origin})
  return res.status(400).json({error:"command is required."})
 }
 if(command.length>8000){
  await audit({kind:"execute",target:command.slice(0,120),status:400,error:"Command exceeds 8000 characters.",origin})
  return res.status(400).json({error:"Command exceeds 8000 characters."})
 }
 if(isBlockedCommand(command)){
  await audit({kind:"execute",target:command.slice(0,120),status:403,error:"Destructive command blocked.",origin})
  return res.status(403).json({error:"This command was blocked by the destructive-command safety list."})
 }
 const currentPlatform=platform()
 const shell=currentPlatform==="win32"
  ? {command:"powershell.exe",args:["-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-Command",command]}
  : {command:"/bin/bash",args:["-lc",command]}
 const child=spawn(shell.command,shell.args,{cwd:cwd||undefined,shell:false,windowsHide:true})
 let stdout=""
 let stderr=""
 const timer=setTimeout(()=>child.kill(),120000)
 child.stdout.on("data",chunk=>{stdout+=chunk; if(stdout.length>120000) stdout=stdout.slice(-120000)})
 child.stderr.on("data",chunk=>{stderr+=chunk; if(stderr.length>120000) stderr=stderr.slice(-120000)})
 child.on("error",async error=>{
  clearTimeout(timer)
  await audit({kind:"execute",target:command.slice(0,120),status:500,error:error.message,origin})
  res.status(500).json({error:`Could not start ${shell.command}.`})
 })
 child.on("close",async code=>{
  clearTimeout(timer)
  const status=code===0?200:500
  await audit({kind:"execute",target:command.slice(0,120),status,error:code===0?null:(stderr||`Exit code ${code}`),origin})
  res.json({ok:code===0,exitCode:code,stdout,stderr})
 })
})

app.get("/files/search", async (req,res)=>{
 const query=String(req.query.q||"").trim().toLowerCase()
 let root
 try{
  root=await realpath(allowedFilesRoot)
 }catch{
  return res.status(404).json({error:"ALLOWED_FILES_ROOT does not exist."})
 }
 const matches=[]
 const ignoredNames=new Set(["node_modules",".git",".svn",".hg",".cache","cache","temp","tmp","system volume information","$recycle.bin"])
 const maxDepth=Number(process.env.FILE_SEARCH_DEPTH || 6)
 const maxResults=25

 const walk=async(directory,depth)=>{
  if(matches.length>=maxResults || depth>maxDepth) return
  let entries=[]
  try{
   entries=await readdir(directory,{withFileTypes:true})
  }catch{
   return
  }

  for(const entry of entries){
   if(matches.length>=maxResults) break
   if(entry.name.startsWith(".") || ignoredNames.has(entry.name.toLowerCase())) continue
   const fullPath=path.join(directory,entry.name)

   if(entry.isSymbolicLink()) continue
   if(entry.isDirectory()){
    await walk(fullPath,depth+1)
    continue
   }
   if(!entry.isFile()) continue

   const name=entry.name
   const relativePath=path.relative(root,fullPath).split(path.sep).join("/")
   if(query && !name.toLowerCase().includes(query) && !relativePath.toLowerCase().includes(query)) continue

   try{
    const stats=await lstat(fullPath)
    const ext=path.extname(name).replace(/^\./,"").toLowerCase()
    matches.push({
     relativePath,
     name,
     ext,
     size:stats.size,
     modifiedAt:stats.mtime.toISOString()
    })
   }catch{}
  }
 }

  try{
   await walk(root,0)
   res.json({ok:true,matches})
  }catch(error){
   console.error("File search failed:",error.message)
   res.status(500).json({error:"File search failed."})
  }
})

app.post("/open", async (req, res) => {
  const kind = req.body?.kind
  const target = typeof req.body?.target === "string" ? req.body.target.trim() : ""
  const origin = req.get("origin") || null

  try {
    if (!["system", "file"].includes(kind)) {
      await audit({ kind, target, status: 400, origin })
      return res.status(400).json({ error: "kind must be \"system\" or \"file\"." })
    }

    if (!target) {
      await audit({ kind, target, status: 400, origin })
      return res.status(400).json({ error: "target is required." })
    }

    if (kind === "system") {
      const systemTargets = {
        recycle_bin: "shell:RecycleBinFolder",
        pictures: path.join(homedir(), "Pictures"),
        downloads: path.join(homedir(), "Downloads"),
        documents: path.join(homedir(), "Documents")
      }

      const resolvedTarget = systemTargets[target]
      if (!resolvedTarget) {
        await audit({ kind, target, status: 403, origin })
        return res.status(403).json({ error: "System target is not allowlisted." })
      }

      try{
       await osAdapter.openSystemLocation(target, resolvedTarget)
      }catch(error){
       await audit({ kind, target, status: 501, error:error.message, origin })
       return res.status(501).json({error:error.message || "This target is unsupported on this platform."})
      }

      await audit({ kind, target, status: 200, origin })
      return res.json({ ok: true, kind, target })
    }

    const resolvedRoot = await realpath(allowedFilesRoot)
    if (target.split(/[\\/]+/).includes("..")) {
      await audit({ kind, target, status: 403, origin })
      return res.status(403).json({ error: "Parent traversal is not allowed." })
    }
    const requestedPath = path.resolve(resolvedRoot, target)

    if (!isInsideRoot(requestedPath, resolvedRoot)) {
      await audit({ kind, target, status: 403, origin })
      return res.status(403).json({ error: "Target is outside ALLOWED_FILES_ROOT." })
    }

    const targetStats = await lstat(requestedPath)
    if (targetStats.isSymbolicLink()) {
      await audit({ kind, target, status: 403, origin })
      return res.status(403).json({ error: "Symbolic links are not allowed." })
    }

    const resolvedTarget = await realpath(requestedPath)
    if (!isInsideRoot(resolvedTarget, resolvedRoot)) {
      await audit({ kind, target, status: 403, origin })
      return res.status(403).json({ error: "Target resolves outside ALLOWED_FILES_ROOT." })
    }

    await access(resolvedTarget, fsConstants.R_OK)
    await osAdapter.openFileLocation(resolvedTarget)

    await audit({ kind, target, status: 200, origin })
    return res.json({ ok: true, kind, target })
  } catch (error) {
    if (error?.code === "ENOENT") {
      await audit({ kind, target, status: 404, error:error.message, origin })
      return res.status(404).json({ error: "Target does not exist." })
    }

    await audit({ kind, target, status: 500, error:error.message, origin })
    console.error("Open request failed:", error.message)
    return res.status(500).json({ error: "Could not open target." })
  }
})

app.use((error, _req, res, _next) => {
  console.error(error)
  res.status(500).json({ error: "Unexpected agent error." })
})

app.listen(agentPort, "127.0.0.1", () => {
  console.log(`Nexo local agent listening on http://127.0.0.1:${agentPort}`)
})
