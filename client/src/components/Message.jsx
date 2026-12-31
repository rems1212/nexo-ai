import { useEffect, useState } from "react"
import ReactMarkdown from "react-markdown"
import LocalActionCard from "./LocalActionCard"
import ComputerTaskCard from "./ComputerTaskCard"


function Message({msg,onCitation}){
 const [selection,setSelection]=useState(null)

 useEffect(()=>{
  const handleMouseUp=()=>{
   const text=window.getSelection()?.toString().trim() || ""
   if(!text || text.length<3){
    setSelection(null)
    return
   }
   const rect=window.getSelection().getRangeAt(0).getBoundingClientRect()
   setSelection({
    text,
    x:Math.min(window.innerWidth-210,Math.max(10,rect.left)),
    y:Math.max(10,rect.top-42)
   })
  }
  document.addEventListener("mouseup",handleMouseUp)
  return ()=>document.removeEventListener("mouseup",handleMouseUp)
 },[])

 const dispatchTextAction=(action)=>{
  window.dispatchEvent(new CustomEvent("nexo:text-action",{detail:{text:selection.text,action}}))
  setSelection(null)
 }

 return(

  <div className={`message ${msg.sender}`}>

   <ReactMarkdown
    components={{
     a:({href,children,...props})=>{
      const citation=href?.match(/^#citation-(\d+)$/)
      if(citation){
       return <button type="button" className="citation-badge" onClick={()=>onCitation?.(Number(citation[1]))}>{children}</button>
      }
      return <a href={href} target="_blank" rel="noreferrer" {...props}>{children}</a>
     }
    }}
   >
    {(msg.text || "").replace(/\[(\d+)\]/g,"[$1](#citation-$1)")}
   </ReactMarkdown>

    {msg.sender === "ai" && msg.localAction && (
     <LocalActionCard action={msg.localAction} status={msg.localActionStatus || "pending"} onStatusChange={status=>{
      window.dispatchEvent(new CustomEvent("nexo:local-action-status",{detail:{actionId:msg.localAction.id || `${msg.localAction.kind}:${msg.localAction.target}`,status}}))
     }}/>
    )}

    {msg.sender==="ai" && msg.computerTask && (
     <ComputerTaskCard plan={msg.computerTask} status={msg.computerTaskStatus||"pending"} onStatusChange={status=>{
      window.dispatchEvent(new CustomEvent("nexo:computer-task-status",{detail:{taskId:msg.computerTask.id||msg.computerTask.explanation,status}}))
     }}/>
    )}

   {selection && (
    <div className="selection-toolbar" style={{left:selection.x,top:selection.y}}>
     <button type="button" onClick={()=>dispatchTextAction("rewrite")}>Rewrite</button>
     <button type="button" onClick={()=>dispatchTextAction("shorten")}>Shorten</button>
     <button type="button" onClick={()=>dispatchTextAction("explain")}>Explain</button>
     <button type="button" onClick={()=>dispatchTextAction("checklist")}>Checklist</button>
     <button type="button" onClick={()=>{window.dispatchEvent(new CustomEvent("nexo:send-to-canvas",{detail:{text:selection.text}}));setSelection(null)}}>Canvas</button>
    </div>
   )}
  </div>

 )

}

export default Message