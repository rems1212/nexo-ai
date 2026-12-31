import { useEffect, useState } from "react"
import { checkAgentHealth, executeOnLocalAgent, type ComputerTaskPlan } from "../services/localAgent"

interface Props {
 plan: ComputerTaskPlan
 status?: "pending" | "executing" | "done" | "cancelled" | "failed"
 onStatusChange?: (status: "pending" | "executing" | "done" | "cancelled" | "failed") => void
}

const platformCommand=(plan:ComputerTaskPlan,platform:string)=>{
 if(platform==="win32") return plan.commands.windows
 if(platform==="darwin") return plan.commands.macos
 if(platform==="linux") return plan.commands.linux
 return plan.commands.windows || plan.commands.macos || plan.commands.linux
}

export default function ComputerTaskCard({plan,status="pending",onStatusChange}:Props){
 const [currentStatus,setCurrentStatus]=useState(status)
 const [platform,setPlatform]=useState("")
 const [command,setCommand]=useState("")
 const [output,setOutput]=useState("")
 const [error,setError]=useState("")

 useEffect(()=>{
  let active=true
  checkAgentHealth().then(health=>{
   if(!active) return
   setPlatform(health.platform)
   setCommand(platformCommand(plan,health.platform))
  }).catch(()=>{
   if(active) setCommand(plan.commands.windows||plan.commands.macos||plan.commands.linux)
  })
  return()=>{active=false}
 },[plan])

 const update=(next:typeof currentStatus)=>{
  setCurrentStatus(next)
  onStatusChange?.(next)
 }

 const execute=async()=>{
  update("executing")
  setError("")
  setOutput("")
  try{
   const result=await executeOnLocalAgent(command,plan.cwd)
   setOutput(result.stdout||result.stderr||"Task completed with no console output.")
   update("done")
  }catch(executionError){
   setError(executionError instanceof Error?executionError.message:"Task failed.")
   update("failed")
  }
 }

 if(currentStatus==="cancelled") return <div className="local-action-card compact"><strong>Task cancelled</strong></div>
 if(currentStatus==="done") return <div className="local-action-card compact opened"><strong>Task completed</strong><span>{plan.explanation}</span>{output&&<pre>{output}</pre>}</div>

 return <div className="local-action-card computer-task-card" role="alert">
  <div>
   <span>COMPUTER TASK REQUEST</span>
   <strong>{plan.explanation}</strong>
   <p>Review the generated command. It will run on your computer only after you approve it.</p>
   {plan.destructive&&<p className="local-action-error">The plan was marked potentially destructive. Review carefully.</p>}
   <pre>{command||"No command generated. Ask for clarification."}</pre>
   {platform&&<small>Target platform: {platform}</small>}
   {error&&<p className="local-action-error">{error}</p>}
  </div>
  <div className="local-action-actions">
   <button type="button" onClick={()=>update("cancelled")}>Cancel</button>
   <button type="button" disabled={!command||currentStatus==="executing"} onClick={execute}>{currentStatus==="executing"?"Running...":"Approve & run"}</button>
  </div>
 </div>
}
