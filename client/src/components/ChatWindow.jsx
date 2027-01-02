import { useState, useEffect, useRef } from "react"
import { Code2, Compass, Copy, Edit3, Feather, RotateCcw, Search, Sparkles, Check, Menu, X, PanelRightOpen, Bookmark } from "lucide-react"
import Message from "./Message"
import InputBox from "./InputBox"
import ArtifactDrawer from "./ArtifactDrawer"
import DesktopControlDrawer from "./DesktopControlDrawer"
import {apiRequest} from "../services/api"
import {fetchLocalAudit,startLocalAgentHealthMonitoring,subscribeLocalAgentStatus} from "../services/localAgent"

const logoUrl = `${import.meta.env.BASE_URL}logo.png`

function ChatWindow({
 messages,
 setMessages,
 saveChat,
 toggleSidebar,
 sidebarOpen,
 currentChatId,
 setCurrentChatId,
 activePage,
 setActivePage,
 chats
}){

 const chatRef = useRef(null)
 const controllerRef = useRef(null)
 const shouldStickToBottomRef = useRef(true)

 const [isGenerating,setIsGenerating] = useState(false)
 const [aiThinking,setAiThinking] = useState(false)
 const [copiedIndex,setCopiedIndex] = useState(null)
 const [model,setModel] = useState("Nexo 1")
 const [responseStyle,setResponseStyle] = useState("Balanced")
 const [compareMode,setCompareMode] = useState(false)
 const [comparison,setComparison]=useState([])
 const [sources,setSources] = useState([])
 const [attachmentStatuses,setAttachmentStatuses]=useState([])
 const [lastUploadedFiles,setLastUploadedFiles]=useState([])
 const [modelNotice,setModelNotice]=useState("")
 const [agentStatus,setAgentStatus]=useState("offline")
 const [storageMode,setStorageMode]=useState("mongo")
 const [auditOpen,setAuditOpen]=useState(false)
 const [auditEntries,setAuditEntries]=useState([])
 const [artifact,setArtifact]=useState(null)
 const [desktopControlOpen,setDesktopControlOpen]=useState(false)
 const [typedGreeting,setTypedGreeting] = useState("")
 const [timeGreeting,setTimeGreeting] = useState("")
 const [typedQuestion,setTypedQuestion] = useState("")
 const [branches,setBranches]=useState([])
 const [activeBranch,setActiveBranch]=useState(0)
 const [originalMessages,setOriginalMessages]=useState([])
 const [selectedSource,setSelectedSource]=useState(null)
 const [library,setLibrary]=useState(()=>JSON.parse(localStorage.getItem("nexo-library") || "[]"))
 const [projects,setProjects]=useState(()=>JSON.parse(localStorage.getItem("nexo-projects") || "[]"))
 const [activeProject,setActiveProject]=useState(()=>localStorage.getItem("nexo-active-project") || null)
 const [memories,setMemories]=useState(()=>JSON.parse(localStorage.getItem("nexo-memories") || "[]"))
 const [memoryPaused,setMemoryPaused]=useState(false)
 const [memoryOpen,setMemoryOpen]=useState(false)
 const [projectPanelOpen,setProjectPanelOpen]=useState(false)
 const [exportOpen,setExportOpen]=useState(false)
 const [redactExports,setRedactExports]=useState(false)
 const [exportFormat,setExportFormat]=useState("md")
 const [topbarMenuOpen,setTopbarMenuOpen]=useState(false)

 useEffect(()=>{
 const stored=localStorage.getItem("nexo-state-version")
 if(!stored){
  const phase1=localStorage.getItem("nexo-library")
  const phase2=localStorage.getItem("nexo-projects")
  if(phase1 || phase2) localStorage.setItem("nexo-migrated-phase1-phase2","true")
  localStorage.setItem("nexo-state-version","3")
 }

 },[])

  const openExportFromWorkspace=()=>{
   setActivePage(null)
   setExportOpen(true)
  }

 const editUploadedFile=async(status)=>{
  const file=lastUploadedFiles.find(item=>item.name===status.name||item.name.replace(/\.[^.]+$/,"")+".png"===status.name)
  if(!file){
   setModelNotice("Original uploaded file is unavailable for editing. Upload it again.")
   return
  }
  const instruction=window.prompt(`Edit ${file.name}\nExamples: rotate 90, resize 1200x800, grayscale, delete page 2, add text "Approved"`)
  if(!instruction) return
  try{
   const body=new FormData()
   body.append("file",file)
   body.append("instruction",instruction)
   const res=await apiRequest("/api/chat/edit",{method:"POST",body})
   if(!res.ok){
    const data=await res.json().catch(()=>null)
    throw new Error(data?.error||"File edit failed.")
   }
   const blob=await res.blob()
   const url=URL.createObjectURL(blob)
   const link=document.createElement("a")
   link.href=url
   link.download=`edited-${file.name}`
   link.click()
   URL.revokeObjectURL(url)
   setModelNotice("Edited file downloaded.")
  }catch(error){
   setModelNotice(error instanceof Error?error.message:"File edit failed.")
  }
 }

 useEffect(()=>{
  startLocalAgentHealthMonitoring()
  return subscribeLocalAgentStatus(status=>{
   setAgentStatus(status==="checking" ? "offline" : status)
  })
 },[])

 useEffect(()=>{
  let active=true
  const checkStorage=async()=>{
   try{
    const res=await apiRequest("/api/health")
    if(!res.ok) return
    const data=await res.json()
    if(active) setStorageMode(data.persistentFallback ? "disk" : data.storageMode || "memory")
   }catch{
    if(active) setStorageMode("unavailable")
   }
  }
  checkStorage()
  const timer=window.setInterval(checkStorage,30000)
  return()=>{active=false;window.clearInterval(timer)}
 },[])

 const quickPrompts = [
  {icon:Search,label:"Deep Research",prompt:"Research this topic in depth and provide a clear summary with key sources:"},
  {icon:Feather,label:"Smart Writing",prompt:"Help me write, improve, or polish:"},
  {icon:Code2,label:"AI Coding",prompt:"Help me design and implement this code:"},
  {icon:Compass,label:"Explore Ideas",prompt:"Explore creative ideas and options for"}
 ]

 useEffect(()=>{
  if(projects.length===0){
   const mock=[
    {id:"project-nexo",name:"Nexo Product",instructions:"Maintain a concise, product-focused tone. Prioritize implementation clarity and avoid unsupported claims.",files:[{id:"brief",name:"Nexo product brief.md",type:"text"}],threads:[{id:"thread-1",title:"MVP planning"}]},
    {id:"project-react",name:"React Workspace",instructions:"Use React, Vite, modern hooks and accessible component patterns.",files:[{id:"readme",name:"README.md",type:"text"}],threads:[{id:"thread-2",title:"Component cleanup"}]}
   ]
   setProjects(mock)
   localStorage.setItem("nexo-projects",JSON.stringify(mock))
  }
 },[projects])

 useEffect(()=>{
  if(memories.length===0){
   const mock=[
    {id:"memory-role",label:"Role",value:"Software product builder",enabled:true},
    {id:"memory-tone",label:"Tone",value:"Clear, direct and friendly",enabled:true},
    {id:"memory-stack",label:"Tech stack",value:"React, Vite, Node.js, MongoDB",enabled:true},
    {id:"memory-constraint",label:"Constraint",value:"Prefer modular, accessible components",enabled:true}
   ]
   setMemories(mock)
   localStorage.setItem("nexo-memories",JSON.stringify(mock))
  }
 },[memories])

 useEffect(()=>{
  localStorage.setItem("nexo-projects",JSON.stringify(projects))
 },[projects])

 useEffect(()=>{
  localStorage.setItem("nexo-memories",JSON.stringify(memories))
 },[memories])

 useEffect(()=>{
  const updateGreeting=()=>{
   const hour=new Date().getHours()
   setTimeGreeting(hour>=5 && hour<12
    ? "Good morning"
    : hour>=12 && hour<17
     ? "Good afternoon"
     : hour>=17 && hour<21
      ? "Good evening"
      : "Good night")
  }

  updateGreeting()
  const timer=window.setInterval(updateGreeting,60000)
  return ()=>window.clearInterval(timer)
 },[])

 useEffect(()=>{
  const openArtifactFromText=(event)=>{
   const text=event.detail || ""
   setArtifact({title:"Selected artifact.txt",content:text,language:"txt"})
  }
  window.addEventListener("nexo:open-artifact",openArtifactFromText)
  return ()=>window.removeEventListener("nexo:open-artifact",openArtifactFromText)
 },[])

 useEffect(()=>{
  if(!timeGreeting) return

  const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const mobileViewport=window.matchMedia("(max-width:760px)").matches
  const greeting=`${timeGreeting}.`
  const question="What will we create today?"

  if(reducedMotion || mobileViewport){
   setTypedGreeting(greeting)
   setTypedQuestion(question)
   return
  }

  let greetingIndex=0
  let questionIndex=0
  let phase="greeting"
  let timer

  const typeNext=()=>{
   if(phase==="greeting"){
    greetingIndex++
    setTypedGreeting(greeting.slice(0,greetingIndex))
    if(greetingIndex>=greeting.length){
     phase="question"
     timer=window.setTimeout(typeNext,260)
     return
    }
   }else if(phase==="question"){
    questionIndex++
    setTypedQuestion(question.slice(0,questionIndex))
    if(questionIndex>=question.length){
     phase="hold"
     timer=window.setTimeout(typeNext,3200)
     return
    }
   }else if(phase==="hold"){
    phase="erase"
    timer=window.setTimeout(typeNext,120)
    return
   }else{
    if(questionIndex>0){
     questionIndex--
     setTypedQuestion(question.slice(0,questionIndex))
    }else if(greetingIndex>0){
     greetingIndex--
     setTypedGreeting(greeting.slice(0,greetingIndex))
    }else{
     phase="greeting"
     timer=window.setTimeout(typeNext,650)
     return
    }
   }

   timer=window.setTimeout(typeNext,phase==="erase" ? 32 : 68)
  }

  setTypedGreeting("")
  setTypedQuestion("")
  timer=window.setTimeout(typeNext,280)
  return ()=>window.clearTimeout(timer)
 },[timeGreeting])

 const startFreshConversation = ()=>{
  setMessages([])
  setCurrentChatId(null)
 }

 const setCurrentProject=(projectId)=>{
  setActiveProject(projectId)
  if(projectId) localStorage.setItem("nexo-active-project",projectId)
  else localStorage.removeItem("nexo-active-project")
  setMessages([])
  setCurrentChatId(null)
 }

 const updateMemory=(id,changes)=>{
  setMemories(prev=>prev.map(memory=>memory.id===id ? {...memory,...changes} : memory))
 }

 const addMemory=()=>{
  const label=window.prompt("Memory label","Preference")
  if(!label) return
  const value=window.prompt(`Value for ${label}`,"")
  if(!value) return
  setMemories(prev=>[...prev,{id:`memory-${Date.now()}`,label,value,enabled:true}])
 }

 const forgetMemory=(id)=>{
  setMemories(prev=>prev.filter(memory=>memory.id!==id))
 }

 const clearMemories=()=>{
  if(window.confirm("Clear all saved memories?")) setMemories([])
 }

 const saveProjectInstructions=(projectId,instructions)=>{
  setProjects(prev=>prev.map(project=>project.id===projectId ? {...project,instructions} : project))
 }

 const exportConversation=()=>{
  const redact=(text)=>redactExports
   ? text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,"[REDACTED EMAIL]").replace(/\b\d{10,}\b/g,"[REDACTED NUMBER]")
   : text
  const clean=messages.map(message=>`${message.sender==="user"?"User":"Nexo"}:\n${redact(message.text)}\n`).join("\n")
  let content=clean
  let mime="text/plain;charset=utf-8"
  let extension=exportFormat

  if(exportFormat==="json"){
   content=JSON.stringify(messages.map(message=>({...message,text:redact(message.text)})),null,2)
   mime="application/json;charset=utf-8"
  }else if(exportFormat==="csv"){
   content="sender,text\n"+messages.map(message=>`"${message.sender}","${redact(message.text).replace(/"/g,'""')}"`).join("\n")
   mime="text/csv;charset=utf-8"
  }else if(exportFormat==="html"){
   content=`<!doctype html><html><head><meta charset="utf-8"><title>Nexo AI Conversation</title></head><body><pre>${clean.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}</pre></body></html>`
   mime="text/html;charset=utf-8"
  }else{
   content=`# Nexo AI Conversation\n\n${clean}`
   mime="text/markdown;charset=utf-8"
  }

  const blob=new Blob([content],{type:mime})
  const url=URL.createObjectURL(blob)
  const link=document.createElement("a")
  link.href=url
  link.download=`nexo-conversation.${extension}`
  link.click()
  URL.revokeObjectURL(url)
  setExportOpen(false)
 }

 const project=projects.find(item=>item.id===activeProject)

 const copyMessage = async (text,index)=>{
  try{
   await navigator.clipboard.writeText(text)
   setCopiedIndex(index)
   window.setTimeout(()=>setCopiedIndex(null),1400)
  }catch{
   setCopiedIndex(null)
   setModelNotice("Clipboard access is unavailable. Select the message text and copy it manually.")
  }
 }

 const regenerateLast = ()=>{
  const lastUser = [...messages].reverse().find(message=>message.sender==="user")
  if(lastUser){
   setMessages(prev=>prev.slice(0,-1))
   sendMessage(lastUser.text)
  }
 }

 const editMessage = (text)=>{
  const index=messages.findLastIndex(message=>message.sender==="user")
  if(index===-1) return
  const base=messages.slice(0,index)
  if(originalMessages.length===0) setOriginalMessages(messages)
  const version={id:Date.now(),title:`Version ${branches.length+1}`,messages:[...messages]}
  setBranches(prev=>[...prev,version])
  setActiveBranch(branches.length+1)
  setMessages(base)
  setCurrentChatId(null)
  window.dispatchEvent(new CustomEvent("nexo:edit-message",{detail:text}))
 }

 const switchBranch=(branchIndex)=>{
  if(branchIndex===0){
   setMessages(originalMessages)
  }else{
   const branch=branches[branchIndex-1]
   if(branch) setMessages(branch.messages)
  }
  setActiveBranch(branchIndex)
 }

 const openArtifact=()=>{
  const match=messages[messages.length-1]?.text?.match(/```(html|md|markdown|csv|jsx|tsx|js|ts|txt)?\n([\s\S]*?)```/)
  if(match){
   setArtifact({title:`Generated artifact.${match[1] || "txt"}`,content:match[2],language:match[1] || "code"})
  }
 }

 const saveArtifact=()=>{
  if(!artifact) return
  const title=window.prompt("Save artifact to Library — title",artifact.title) || artifact.title
  const tag=window.prompt("Add a tag","Artifact") || "Artifact"
  const item={id:Date.now(),title,type:"artifact",content:artifact.content,tag,createdAt:new Date().toISOString()}
  const next=[item,...library]
  setLibrary(next)
  localStorage.setItem("nexo-library",JSON.stringify(next))
 }

 const saveMessage=(message)=>{
  const title=window.prompt("Save response to Library — title",message.text.slice(0,70)||"Saved response") || "Saved response"
  const tag=window.prompt("Add a tag","Chat") || "Chat"
  const item={id:Date.now(),title,type:"message",content:message.text,tag,createdAt:new Date().toISOString()}
  const next=[item,...library]
  setLibrary(next)
  localStorage.setItem("nexo-library",JSON.stringify(next))
 }

 // 🔹 Send Message
 const sendMessage = async (text,files=[],options={})=>{

  if(!text.trim() && files.length === 0) return

  setIsGenerating(true)
  setAiThinking(true)
  setSources([])
  setAttachmentStatuses([])
  setLastUploadedFiles(files.map(item=>item.file))

  const controller = new AbortController()
  controllerRef.current = controller

  const userMsg = {sender:"user",text}

  const fileSources=files.map((item,index)=>({
   title:item.file.name,
   url:`#file-${index+1}`,
   excerpt:item.file.type.startsWith("image") ? "Attached image for visual context." : "Attached file content supplied to Nexo AI.",
   fileName:item.file.name,
   type:"file"
  }))
  setSources(fileSources)

  // show user message instantly
  setMessages(prev => [...prev,userMsg])

  let aiText = ""

  try{

   const body = new FormData()
   body.append("message",text)
   body.append("model",options.model || "Nexo 1")
   body.append("responseStyle",options.responseStyle || "Balanced")
   body.append("allowLocalActions",options.allowLocalActions===true ? "true" : "false")
   if(project){
    body.append("projectId",project.id)
    body.append("projectInstructions",project.instructions || "")
    body.append("pinnedFiles",JSON.stringify(project.files || []))
   }
   if(!memoryPaused){
    body.append("memories",JSON.stringify(memories.filter(memory=>memory.enabled)))
   }
   if(options.deepResearch) body.append("deepResearch","true")
   if(currentChatId) body.append("chatId",currentChatId)
   files.forEach(item=>body.append("files",item.file))

   const res = await apiRequest("/api/chat",{
    method:"POST",
    signal:controller.signal,
    body
   })

   if(compareMode){
    setComparison(prev=>[...prev,{model:options.model || model,text:""}])
   }

   if(!res.ok){
    const errorData = await res.json().catch(()=>null)
    throw new Error(errorData?.error || errorData?.reply || `Request failed (${res.status})`)
   }

   const reader = res.body.getReader()
   const decoder = new TextDecoder("utf-8")
   let streamBuffer = ""
   let streamFinished = false

   setAiThinking(false)

   // create empty AI message
   setMessages(prev => [...prev,{sender:"ai",text:""}])

   while(true){

    const {done,value} = await reader.read()

    streamBuffer += decoder.decode(value || new Uint8Array(),{stream:!done})

    let frameEnd = streamBuffer.indexOf("\n\n")

    while(frameEnd !== -1){
     const frame = streamBuffer.slice(0,frameEnd)
     streamBuffer = streamBuffer.slice(frameEnd + 2)

     for(const line of frame.split("\n")){
      if(!line.startsWith("data:")) continue

      const payload = line.slice(5).trim()
      if(!payload) continue

      let event
      try{
       event = JSON.parse(payload)
      }catch{
       throw new Error("Received an invalid response from the server.")
      }

      if(event.type === "chat_id" && event.chatId){
       setCurrentChatId(event.chatId)
      }

      if(event.type === "sources"){
       setSources(Array.isArray(event.sources) ? event.sources : [])
      }

      if(event.type === "model_switch"){
        setModelNotice(event.message)
       window.dispatchEvent(new CustomEvent("nexo:model-switch",{
        detail:{model:event.model,message:event.message}
       }))
      }

      if(event.type === "local_action"){
       setMessages(prev=>{
       const next=[...prev]
       const lastIndex=next.length-1
       if(lastIndex>=0 && next[lastIndex]?.sender==="ai"){
        next[lastIndex]={...next[lastIndex],localAction:event.localAction,localActionStatus:"pending"}
       }
       return next
       })
      }

      if(event.type==="computer_task"){
       setMessages(prev=>{
        const next=[...prev]
        const lastIndex=next.length-1
        if(lastIndex>=0&&next[lastIndex]?.sender==="ai"){
         next[lastIndex]={...next[lastIndex],computerTask:event.computerTask,computerTaskStatus:"pending"}
        }
        return next
       })
      }

      if(event.type === "attachment_status"){
       const status=event.attachment
       setAttachmentStatuses(prev=>[
        ...prev.filter(item=>item.name!==status.name),
        status
       ])
      }

      if(event.type === "delta"){
       aiText += event.content || ""
       if(compareMode){
        setComparison(prev=>prev.map((item,index)=>index===prev.length-1 ? {...item,text:item.text+(event.content||"")} : item))
       }
      }

      if(event.type === "error"){
       throw new Error(event.message || "AI response failed")
      }

      if(event.type === "done"){
       streamFinished = true
      }
     }

     frameEnd = streamBuffer.indexOf("\n\n")
    }

    if(aiText){
     setMessages(prev => {

      const updated = [...prev]

      updated[updated.length - 1] = {
       sender:"ai",
       text:aiText
      }

      return updated

     })
    }

    if(done) break

   }

   if(!streamFinished){
    throw new Error("AI response ended unexpectedly. Please try again.")
   }

   await saveChat()
   setIsGenerating(false)

  }catch(err){

   if(err.name === "AbortError" || /request cancelled/i.test(err.message || "")){
    setMessages(prev=>{
     const updated=[...prev]
     const last=updated[updated.length-1]
     if(last?.sender==="ai" && !last.text){
      updated.splice(updated.length-1,1)
     }
     return updated
    })
   }else{
    setMessages(prev => {
     const updated = [...prev]
     const last = updated[updated.length - 1]

     if(last?.sender === "ai" && !last.text){
      updated[updated.length - 1] = {
       sender:"ai",
       text:err.message || "AI response failed"
      }
     }else{
      updated.push({sender:"ai",text:err.message || "AI response failed"})
     }

     return updated
    })
   }

   setIsGenerating(false)
   setAiThinking(false)

  }

 }

 // 🔹 Stop Generation
 const stopGeneration = ()=>{

  if(controllerRef.current){
   controllerRef.current.abort()
  }

  setIsGenerating(false)

 }

 // 🔹 Auto Scroll
 useEffect(()=>{
  const chat=chatRef.current
  if(!chat) return
  if(messages.length===0){
   chat.scrollTop=0
   shouldStickToBottomRef.current=true
   return
  }
  if(shouldStickToBottomRef.current){
   chat.scrollTop=chat.scrollHeight
  }

 },[messages])

 const handleMessagesScroll=()=>{
  const chat=chatRef.current
  if(!chat) return
  const distanceFromBottom=chat.scrollHeight-chat.scrollTop-chat.clientHeight
  shouldStickToBottomRef.current=distanceFromBottom<80
 }

 useEffect(()=>{
  const handleStatus=(event)=>{
   const {actionId,status}=event.detail || {}
   setMessages(prev=>prev.map(msg=>{
    const id=msg.localAction ? (msg.localAction.id || `${msg.localAction.kind}:${msg.localAction.target}`) : null
    return id===actionId ? {...msg,localActionStatus:status} : msg
   }))
  }
  window.addEventListener("nexo:local-action-status",handleStatus)
  return ()=>window.removeEventListener("nexo:local-action-status",handleStatus)
 },[setMessages])

 useEffect(()=>{
  const handleStatus=(event)=>{
   const {taskId,status}=event.detail||{}
   setMessages(prev=>prev.map(msg=>{
    const id=msg.computerTask ? (msg.computerTask.id||msg.computerTask.explanation) : null
    return id===taskId ? {...msg,computerTaskStatus:status} : msg
   }))
  }
  window.addEventListener("nexo:computer-task-status",handleStatus)
  return()=>window.removeEventListener("nexo:computer-task-status",handleStatus)
 },[setMessages])

 return(

  <div className="chat-window">

   <button className="toggle-btn" onClick={toggleSidebar}>
    {sidebarOpen ? <X size={17} strokeWidth={2.2}/> : <Menu size={17} strokeWidth={2.2}/>}
   </button>

   <header className="chat-topbar">
    <div className="chat-title">
     <span className="status-dot"/>
     <strong>Nexo AI</strong>
     {project && <span className="active-project-chip">{project.name}</span>}
     <span className="chat-model">{model}</span>
     <span className={`agent-status ${agentStatus}`}><i/>Local Agent: {agentStatus==="connected"?"Connected":"Offline"}</span>
     <button className="agent-audit-button" onClick={async()=>{
      try{
       setAuditEntries(await fetchLocalAudit())
      }catch(error){
       setAuditEntries([{timestamp:new Date().toISOString(),kind:"audit",target:"-",status:500,error:error.message,origin:""}])
      }
      setAuditOpen(true)
     }}>Activity</button>
     <button className="agent-audit-button" onClick={()=>setDesktopControlOpen(true)}>Desktop Control</button>
     {storageMode==="memory" && <span className="storage-mode-badge">Temporary storage</span>}
     {storageMode==="disk" && <span className="storage-mode-badge">Persistent local fallback</span>}
    </div>
    <div className="topbar-actions">
    <button className="topbar-compact-action" onClick={()=>setProjectPanelOpen(true)} aria-label="Choose project">Projects</button>
    <button className="topbar-compact-action" onClick={()=>setMemoryOpen(true)} aria-label="Manage memory">Memory</button>
    <button className="topbar-compact-action" onClick={()=>setExportOpen(true)} aria-label="Export conversation">Export</button>
     <button className="topbar-new-chat" onClick={startFreshConversation} aria-label="Start a new conversation">New chat</button>
     <button className="topbar-mobile-more" onClick={()=>setTopbarMenuOpen(!topbarMenuOpen)} aria-label="More workspace actions" aria-expanded={topbarMenuOpen}>More</button>
     {topbarMenuOpen && (
      <div className="topbar-more-menu">
       <button onClick={()=>{setProjectPanelOpen(true);setTopbarMenuOpen(false)}}>Projects</button>
       <button onClick={()=>{setMemoryOpen(true);setTopbarMenuOpen(false)}}>Memory</button>
       <button onClick={()=>{setExportOpen(true);setTopbarMenuOpen(false)}}>Export</button>
      </div>
     )}
    </div>
   </header>

   <div className="messages" ref={chatRef} onScroll={handleMessagesScroll}>

    {activePage && (
     <WorkspacePanel
      page={activePage}
      onClose={()=>setActivePage(null)}
      sendMessage={sendMessage}
      chats={chats}
     library={library}
     projects={projects}
     activeProject={activeProject}
     onProjectSelect={setCurrentProject}
     onOpenExport={openExportFromWorkspace}
     />
    )}

     {project && (
      <div className="composer-project-context">
     <span>Project</span><strong>{project.name}</strong>
     <button onClick={()=>setCurrentProject(null)}>Exit project</button>
      </div>
     )}

    {auditOpen && (
     <div className="modal-backdrop" onMouseDown={()=>setAuditOpen(false)}>
      <section className="audit-modal" onMouseDown={event=>event.stopPropagation()}>
       <div className="modal-head">
        <div><span>LOCAL AGENT</span><h2>Recent activity</h2><p>Read-only audit trail from this computer.</p></div>
        <button onClick={()=>setAuditOpen(false)} aria-label="Close activity"><X size={16}/></button>
       </div>
       <div className="audit-list">
        {auditEntries.length===0 ? <p>No local actions recorded yet.</p> : auditEntries.map((entry,index)=>(
         <div key={`${entry.timestamp}-${index}`}>
          <span className={`audit-status ${entry.status>=400?"failed":"ok"}`}>{entry.status}</span>
          <strong>{entry.kind} · {entry.target}</strong>
          <small>{new Date(entry.timestamp).toLocaleString()}</small>
          {entry.error && <p>{entry.error}</p>}
         </div>
        ))}
       </div>
      </section>
     </div>
    )}

    {branches.length > 0 && (
    <div className="branch-switcher">
     <span>Version</span>
     <button className={activeBranch===0?"active":""} onClick={()=>switchBranch(0)}>Original</button>
     {branches.map((branch,index)=>(
      <button key={branch.id} className={activeBranch===index+1?"active":""} onClick={()=>switchBranch(index+1)}>{index+1}/{branches.length+1}</button>
     ))}
    </div>
    )}

    {!activePage && messages.length === 0 && (
     <div className="welcome">
      <div className="welcome-kicker"><Sparkles size={14}/> NEXO AI WORKSPACE</div>
      <div className="welcome-orb"><img src={logoUrl} alt="Nexo AI"/></div>
      <h1><span className="typed-greeting">{typedGreeting}</span>{typedQuestion === "" && <span className="typing-caret"/>}<br/><span className="welcome-question">{typedQuestion}</span>{typedQuestion !== "" && <span className="typing-caret"/>}</h1>
      <p>Ask a question, write something great, analyze a file, or explore an idea.</p>
      <div className="quick-grid">
       {quickPrompts.map((item)=>(
        <QuickPrompt key={item.label} item={item} sendMessage={sendMessage}/>
       ))}
      </div>
     </div>
    )}

    {messages.map((msg,index)=>(
     <div className="message-row" key={index}>
      <Message msg={msg} onCitation={citation=>setSelectedSource(sources[citation-1] || null)}/>
      {msg.text && (
       <div className={`message-actions ${msg.sender}`}>
        <button onClick={()=>copyMessage(msg.text,index)} aria-label="Copy message">
         {copiedIndex === index ? <Check size={13}/> : <Copy size={13}/>}
        </button>
        {msg.sender==="ai" && index === messages.length-1 && (
         <button onClick={regenerateLast} aria-label="Regenerate response"><RotateCcw size={13}/></button>
        )}
        {msg.sender==="ai" && /```/.test(msg.text) && (
         <button onClick={openArtifact} aria-label="Open artifact canvas"><PanelRightOpen size={13}/></button>
        )}
        {msg.sender==="ai" && (
         <button onClick={()=>saveMessage(msg)} aria-label="Save message to library"><Bookmark size={13}/></button>
        )}
        {msg.sender==="user" && (
         <button onClick={()=>editMessage(msg.text)} aria-label="Edit message"><Edit3 size={13}/></button>
        )}
       </div>
      )}
     </div>
    ))}

    {aiThinking && (
     <div className="ai-thinking"><span/><span/><span/> Nexo is thinking</div>
    )}

    {attachmentStatuses.map(status=>(
     <div key={status.name} className={`attachment-status ${status.status}`}>
      <span>{status.status==="uploaded" ? "Uploaded" : status.status==="parsing" ? "Parsing document..." : status.status==="ready" ? (status.kind==="image" ? "Image ready" : "Document ready") : "Document parse failed"}</span>
      <strong>{status.name}</strong>
      {status.method && <small>Extraction: {status.method}</small>}
      {status.error && <small>{status.error}</small>}
      {status.status==="ready" && <button type="button" onClick={()=>editUploadedFile(status)}>Edit uploaded file</button>}
     </div>
    ))}

    {modelNotice && (
     <div className="model-notice" role="status">
      <span>{modelNotice}</span>
      <button onClick={()=>setModelNotice("")} aria-label="Dismiss model notice"><X size={12}/></button>
     </div>
    )}

    {(selectedSource || sources.length > 0) && (
     <aside className="source-panel">
      <div className="source-panel-head"><strong>Sources</strong><button onClick={()=>setSelectedSource(null)} aria-label="Close source drawer"><X size={13}/></button></div>
      <div>
       {sources.map((source,index)=>(
        <button key={`${source.url}-${index}`} onClick={()=>setSelectedSource(source)} className={selectedSource===source?"active":""}>
         {index+1}. {source.title || source.url}
        </button>
       ))}
      </div>
      {selectedSource && <div className="source-excerpt"><span>{selectedSource.fileName || selectedSource.title}</span><p>{selectedSource.excerpt || "Matched source excerpt."}</p></div>}
     </aside>
    )}

    {compareMode && comparison.length > 0 && (
     <aside className="compare-panel">
      <strong>Parallel responses</strong>
      {comparison.map((item,index)=>(
       <div key={`${item.model}-${index}`}><span>{item.model}</span><p>{item.text || "Generating..."}</p></div>
      ))}
      {comparison.every(item=>item.text) && (
       <div className="compare-actions">
        <button onClick={()=>setArtifact({title:"Merged comparison.md",content:comparison.map(item=>`## ${item.model}\n\n${item.text}`).join("\n\n"),language:"markdown"})}>Merge into Artifact</button>
        <button onClick={()=>{const winner=comparison[0];setMessages(prev=>[...prev,{sender:"ai",text:winner.text}])}}>Pick winner</button>
       </div>
      )}
     </aside>
    )}

    {artifact && (
     <ArtifactDrawer
      artifact={artifact}
      onClose={()=>setArtifact(null)}
      onPatchSelection={selection=>window.dispatchEvent(new CustomEvent("nexo:edit-message",{detail:`Patch only this selected snippet:\n\n${selection}`}))}
      onSave={saveArtifact}
     />
    )}

    {desktopControlOpen && <DesktopControlDrawer onClose={()=>setDesktopControlOpen(false)}/>}

   </div>

   <InputBox
    sendMessage={sendMessage}
    isGenerating={isGenerating}
    stopGeneration={stopGeneration}
    model={model}
    onModelChange={setModel}
    responseStyle={responseStyle}
    onResponseStyleChange={setResponseStyle}
    compareMode={compareMode}
    onCompareModeChange={setCompareMode}
    memoryPaused={memoryPaused}
    onMemoryPauseChange={setMemoryPaused}
   />

    {memoryOpen && (
     <div className="modal-backdrop" onMouseDown={()=>setMemoryOpen(false)}>
      <section className="memory-modal" onMouseDown={event=>event.stopPropagation()}>
       <div className="modal-head">
        <div><span>PRIVATE WORKSPACE</span><h2>Memory manager</h2><p>Control what Nexo remembers across conversations.</p></div>
        <button onClick={()=>setMemoryOpen(false)} aria-label="Close memory manager"><X size={16}/></button>
       </div>
       <div className="memory-controls">
        <button onClick={addMemory}>Add memory</button>
        <button onClick={clearMemories} disabled={memories.length===0} title={memories.length===0 ? "No saved memories to clear." : "Clear all saved memories"}>Clear all</button>
       </div>
       <div className="memory-list">
        {memories.length===0 ? <p>No saved memories.</p> : memories.map(memory=>(
         <div className="memory-item" key={memory.id}>
          <button className={`memory-toggle ${memory.enabled?"enabled":""}`} onClick={()=>updateMemory(memory.id,{enabled:!memory.enabled})} aria-label={`Toggle ${memory.label}`}/>
          <div>
           <strong>{memory.label}</strong>
           <input value={memory.value} onChange={event=>updateMemory(memory.id,{value:event.target.value})}/>
          </div>
          <button onClick={()=>forgetMemory(memory.id)}>Forget this</button>
         </div>
        ))}
       </div>
      </section>
     </div>
    )}

    {projectPanelOpen && (
     <div className="modal-backdrop" onMouseDown={()=>setProjectPanelOpen(false)}>
      <section className="project-modal" onMouseDown={event=>event.stopPropagation()}>
       <div className="modal-head">
        <div><span>PROJECTS</span><h2>Choose project workspace</h2><p>Project instructions and files stay isolated.</p></div>
        <button onClick={()=>setProjectPanelOpen(false)} aria-label="Close projects"><X size={16}/></button>
       </div>
       <div className="project-list">
        {projects.map(item=>(
         <article key={item.id} className={activeProject===item.id?"active":""}>
          <button onClick={()=>{setCurrentProject(item.id);setProjectPanelOpen(false)}}><strong>{item.name}</strong><span>{item.threads.length} threads · {item.files.length} pinned files</span></button>
          <label>Instructions<textarea value={item.instructions} onChange={event=>saveProjectInstructions(item.id,event.target.value)}/></label>
         </article>
        ))}
       </div>
      </section>
     </div>
    )}

    {exportOpen && (
     <div className="modal-backdrop" onMouseDown={()=>setExportOpen(false)}>
      <section className="export-modal" onMouseDown={event=>event.stopPropagation()}>
       <div className="modal-head">
        <div><span>EXPORT</span><h2>Clean transcript</h2><p>Export this conversation in a reusable format.</p></div>
        <button onClick={()=>setExportOpen(false)} aria-label="Close export"><X size={16}/></button>
       </div>
       <label className="export-format">Format<select value={exportFormat} onChange={event=>setExportFormat(event.target.value)}><option value="md">Markdown (.md)</option><option value="json">JSON (.json)</option><option value="csv">CSV (.csv)</option><option value="html">Print-ready HTML (.html)</option></select></label>
       <label className="export-redact"><input type="checkbox" checked={redactExports} onChange={event=>setRedactExports(event.target.checked)}/>Redact sensitive info</label>
       <button className="export-primary" onClick={exportConversation} disabled={messages.length===0} title={messages.length===0 ? "No conversation to export." : "Download this conversation"}>Download transcript</button>
      </section>
     </div>
    )}

  </div>

 )

}

function QuickPrompt({item,sendMessage}){
 const Icon = item.icon

 return(
  <button onClick={()=>sendMessage(item.prompt)}>
   <span><Icon size={17}/></span>
   <strong>{item.label}</strong>
   <small>{item.label==="Deep Research" ? "Research clearly with useful sources" : item.label==="Smart Writing" ? "Write and polish with the right tone" : item.label==="AI Coding" ? "Build, debug, and explain code" : "Create and compare fresh ideas"}</small>
  </button>
 )
}

function WorkspacePanel({page,onClose,sendMessage,chats=[],library=[],projects=[],activeProject,onProjectSelect,onOpenExport}){
 const [query,setQuery]=useState("")
 const [tag,setTag]=useState("All")
 const filteredLibrary=library.filter(item=>{
  const matchesText=`${item.title} ${item.content} ${item.tag}`.toLowerCase().includes(query.toLowerCase())
  return matchesText && (tag==="All" || item.tag===tag)
 })
 const panels={
  explore:{
   title:"Explore",
   description:"Start with a guided idea and let Nexo help you investigate it.",
   actions:["Explain a complex topic","Compare two options","Create a practical plan","Research a recent event"]
  },
  projects:{
   title:"Projects",
   description:"Keep related work organized around a goal.",
   actions:["Create a project brief","Build a website plan","Plan a study roadmap","Organize a content calendar"]
  },
  code:{
   title:"Code workspace",
   description:"Move from problem to working implementation.",
   actions:["Review this code","Fix a bug","Explain this codebase","Generate tests"]
  },
  library:{
   title:"Library",
   description:"Browse recent conversations and reusable prompts.",
   actions:["Open recent chats","Summarize a chat","Find reusable prompts","Export a conversation"]
  }
 }
 const data=panels[page] || panels.explore

 return(
  <section className="workspace-panel">
   <div className="workspace-panel-head">
    <div><span>WORKSPACE</span><h2>{data.title}</h2><p>{data.description}</p></div>
    <button onClick={onClose} aria-label="Close workspace"><X size={15} strokeWidth={2.2}/></button>
   </div>
   <div className="workspace-actions">
    {data.actions.map(action=>(
     <button key={action} onClick={()=> {
      if(page==="library" && action==="Open recent chats"){
       onClose()
       return
      }
      if(page==="library" && action==="Export a conversation"){
       onOpenExport()
       return
      }
      onClose()
      sendMessage(`${action}:`)
     }}>
      <Sparkles size={15}/><span>{action}</span>
     </button>
    ))}
   </div>
   {page==="library" && chats.length > 0 && (
    <div className="workspace-recent">
     <h3>Recent conversations</h3>
     {chats.slice(0,8).map(chat=><div key={chat._id}>{chat.title || "New Chat"}</div>)}
    </div>
   )}
   {page==="library" && (
    <div className="library-panel">
     <div className="library-toolbar">
      <input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search saved items" aria-label="Search library"/>
      <select value={tag} onChange={event=>setTag(event.target.value)} aria-label="Filter library tags">
       <option>All</option>
       {[...new Set(library.map(item=>item.tag))].map(value=><option key={value}>{value}</option>)}
      </select>
     </div>
     {filteredLibrary.length===0 ? (
      <div className="library-empty">No saved items found.</div>
     ) : filteredLibrary.map(item=>(
      <article key={item.id} className="library-item">
       <div><strong>{item.title}</strong><span>{item.type} · {item.tag}</span></div>
       <p>{item.content.slice(0,180)}</p>
      </article>
     ))}
    </div>
   )}
   {page==="projects" && (
    <div className="project-grid">
     {projects.map(item=>(
      <button key={item.id} className={activeProject===item.id?"active":""} onClick={()=>onProjectSelect(item.id)}>
       <strong>{item.name}</strong>
       <span>{item.instructions}</span>
       <small>{item.files.length} pinned files · {item.threads.length} threads</small>
      </button>
     ))}
    </div>
   )}
  </section>
 )
}

export default ChatWindow