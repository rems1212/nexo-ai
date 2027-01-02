import { useState , useRef , useEffect } from "react"
import { ArrowUp, Check, ChevronDown, Globe2, Mic, Paperclip, Square, X } from "lucide-react"
import useVoiceCommand from "../hooks/useVoiceCommand"

function InputBox({ sendMessage, isGenerating, stopGeneration, model, onModelChange, responseStyle, onResponseStyleChange, compareMode, onCompareModeChange, memoryPaused, onMemoryPauseChange }) {

 const [message,setMessage] = useState("")
 const [showPopup,setShowPopup] = useState(false)
 const [files,setFiles] = useState([])
 const [deepResearch,setDeepResearch] = useState(false)
 const [openMenu,setOpenMenu] = useState(null)
 const [slashOpen,setSlashOpen] = useState(false)
 const [slashQuery,setSlashQuery] = useState("")
 const [attachmentError,setAttachmentError] = useState("")
 
 const popupRef = useRef(null)
 const messageRef=useRef(message)
 const filesRef=useRef(files)
 const previewUrlsRef = useRef(new Set())
 const voice=useVoiceCommand(text=>{
  const combined=`${messageRef.current}${messageRef.current?" ":""}${text}`.trim()
  sendMessage(combined,filesRef.current,{deepResearch,model,responseStyle,allowLocalActions:true})
  setMessage("")
  setFiles([])
 })
 useEffect(()=>{messageRef.current=message},[message])
 useEffect(()=>{filesRef.current=files},[files])

 useEffect(()=>{
  const previewUrls = previewUrlsRef.current
  return ()=>{
   previewUrls.forEach(url=>URL.revokeObjectURL(url))
   previewUrls.clear()
  }
 },[])

 useEffect(() => {

 const handleClickOutside = (event) => {

  if (popupRef.current && !popupRef.current.contains(event.target)) {
   setShowPopup(false)
  }

 }

 document.addEventListener("mousedown", handleClickOutside)

 return () => {
  document.removeEventListener("mousedown", handleClickOutside)
 }

}, [])

 useEffect(()=>{
  const handleEdit=(event)=>{
   setMessage(event.detail || "")
   setTimeout(()=>document.querySelector(".chat-input")?.focus(),0)
  }
  const handleTextAction=(event)=>{
   const {text,action}=event.detail || {}
   if(!text) return
   const prompts={
    rewrite:`Rewrite this text naturally while preserving meaning:\n\n${text}`,
    shorten:`Shorten this text while keeping the key meaning:\n\n${text}`,
    explain:`Explain this text in simple terms:\n\n${text}`,
    checklist:`Turn this text into a clear checklist:\n\n${text}`
   }
   setMessage(prompts[action] || text)
   setTimeout(()=>document.querySelector(".chat-input")?.focus(),0)
  }
  const handleSendToCanvas=(event)=>{
   const {text}=event.detail || {}
   if(text) window.dispatchEvent(new CustomEvent("nexo:open-artifact",{detail:text}))
  }
  window.addEventListener("nexo:edit-message",handleEdit)
  window.addEventListener("nexo:text-action",handleTextAction)
  window.addEventListener("nexo:send-to-canvas",handleSendToCanvas)
  return ()=>{
   window.removeEventListener("nexo:edit-message",handleEdit)
   window.removeEventListener("nexo:text-action",handleTextAction)
   window.removeEventListener("nexo:send-to-canvas",handleSendToCanvas)
  }
 },[])

 const slashCommands=[
  {label:"summarize",description:"Summarize the current context"},
  {label:"diff",description:"Explain or review differences"},
  {label:"sql",description:"Create or improve a SQL query"},
  {label:"translate",description:"Translate text clearly"},
  {label:"extract-table",description:"Extract structured table data"},
  {label:"checklist",description:"Turn work into clear action items"}
 ]

 const applySlashCommand=(command)=>{
  setMessage(`/${command} `)
  setSlashOpen(false)
  setTimeout(()=>document.querySelector(".chat-input")?.focus(),0)
 }

 const filteredSlashCommands=slashCommands.filter(command=>`${command.label} ${command.description}`.toLowerCase().includes(slashQuery.toLowerCase()))

 const getFileBadge=(name)=>{
  const extension=name.includes(".") ? name.split(".").pop() : ""
  return extension ? extension.toUpperCase().slice(0,4) : "FILE"
 }

 const togglePopup = () =>{
  setShowPopup(!showPopup)
 }

 const startVoiceInput = ()=>{
  if(voice.listening) voice.stop()
  else voice.start()
 }

 const handleKeyPress = (e) => {

  if(e.key === "Enter" && !e.shiftKey){
   e.preventDefault()
   if(!message.trim() && files.length === 0) return
   sendMessage(message,files,{deepResearch,model,responseStyle,allowLocalActions:true})
   setMessage("")
   setFiles([])
  }

 }

 const handleFileUpload = (e) => {

 const selected = Array.from(e.target.files)
 const supported = selected.filter(file=>{
 const isText = /\.(txt|md|csv|json|js|jsx|ts|tsx|css|html|log|xml|yaml|yml|ini|conf|sql|py|java|c|cpp|h|go|rs|php|rb|sh)$/i.test(file.name)
 const isDocument = /\.(pdf|docx|pptx|ppt|odt|odp|rtf|epub)$/i.test(file.name)
 const isSpreadsheet = /\.(xlsx|xls|ods)$/i.test(file.name)
 const isImage = /^image\/(png|jpeg|jpg|gif|webp|bmp|tiff|svg|heic|heif|avif)$/i.test(file.type) || /\.(png|jpe?g|gif|webp|bmp|tiff?|svg|heic|heif|avif)$/i.test(file.name)
 return isText || isDocument || isSpreadsheet || isImage
 })

 const rejectedCount = selected.length - supported.length
 setAttachmentError(rejectedCount > 0 ? `${rejectedCount} unsupported file(s) were not added.` : "")

 if(supported.length === 0){
 e.target.value=""
 return
 }

 const availableSlots=Math.max(0,10-files.length)
 const accepted=supported.slice(0,availableSlots)
 const newFiles = accepted.map(file => ({
  file,
  preview: file.type.startsWith("image")
   ? URL.createObjectURL(file)
   : null
 }))

 newFiles.forEach(item=>{
  if(item.preview) previewUrlsRef.current.add(item.preview)
 })

 setFiles(prev => [...prev,...newFiles])

 if(supported.length > availableSlots){
  setAttachmentError(`Maximum 10 attachments are allowed. ${supported.length-availableSlots} file(s) were not added.`)
 }

 setShowPopup(false)
 e.target.value=""

}



 return(

 <div className="input-box">

 <div className="input-wrapper">
  

  {/* PLUS BUTTON */}

  <button
   type="button"
   className={`icon-btn left ${showPopup ? "active" : ""}`}
   onClick={togglePopup}
   aria-label="Add attachments"
  >
   <Paperclip size={18}/>
  </button>


  {/* FILE PREVIEW INSIDE INPUT */}

  {files.length > 0 && (

   <div className="file-preview-container">

    {files.map((item,index)=>(

     <div className="file-preview" key={index}>

      {item.preview ? (
       <img src={item.preview} alt={item.file.name}/>
      ) : (
       <div className="file-box" title={item.file.name}>
        <span className="file-type-badge">{getFileBadge(item.file.name)}</span>
       </div>
      )}

      <button
       className="remove-file"
       type="button"
       aria-label={`Remove ${item.file.name}`}
       onClick={()=>{
        const removed = files[index]
        if(removed.preview){
         URL.revokeObjectURL(removed.preview)
         previewUrlsRef.current.delete(removed.preview)
        }
        setFiles(files.filter((_,i)=>i!==index))
       }}
      >
       <X size={11} strokeWidth={3}/>
      </button>

     </div>

    ))}

   </div>
   

  )}


  {/* TEXTAREA */}

  <textarea
 value={message}

 onChange={(e)=>{
  const value=e.target.value
  setMessage(value)
  setSlashOpen(value.startsWith("/"))
  setSlashQuery(value.slice(1))
 }}

 onKeyDown={handleKeyPress}
 placeholder="Ask anything..."
 rows="1"
 className="chat-input"
/>

 {slashOpen && (
  <div className="slash-menu">
   <div className="slash-menu-title">Quick commands</div>
   {filteredSlashCommands.map(command=>(
    <button type="button" key={command.label} onClick={()=>applySlashCommand(command.label)}>
     <code>/{command.label}</code><span>{command.description}</span>
    </button>
   ))}
   {filteredSlashCommands.length===0 && <div className="slash-empty">No commands found</div>}
  </div>
 )}
  


  {/* MIC */}

  <button
   type="button"
   className={`icon-btn right ${voice.listening ? "active" : ""}`}
   onClick={startVoiceInput}
   aria-label="Voice input"
  >
   <Mic size={18}/>
  </button>

 </div>

  {voice.listening && (
   <div className="voice-live" role="status">
    <span className="voice-pulse"/>
    <strong>Listening...</strong>
    {voice.interimTranscript && <span>{voice.interimTranscript}</span>}
   </div>
  )}

 <button
 className="send-button"
onClick={()=> {

 if(isGenerating){
  stopGeneration()
 }
else if(message.trim() || files.length){
  sendMessage(message,files,{deepResearch,model,responseStyle,allowLocalActions:true})
  setMessage("")
  setFiles([])
 }

}}
>

{isGenerating ? <Square size={15} fill="currentColor"/> : <ArrowUp size={18}/>}

</button>

 <div className="composer-tools">
 <button type="button" className={`composer-tool ${memoryPaused ? "active" : ""}`} onClick={()=>onMemoryPauseChange(!memoryPaused)}>
  Memory {memoryPaused ? "off" : "on"}
 </button>
  <button type="button" className={`composer-tool ${deepResearch ? "active" : ""}`} onClick={()=>setDeepResearch(!deepResearch)}>
   <Globe2 size={13}/> Deep research
  </button>
  <button type="button" className={`composer-tool ${compareMode ? "active" : ""}`} onClick={()=>onCompareModeChange(!compareMode)}>
   Compare
  </button>
  <div className="composer-menu">
   <button type="button" className="composer-model" onClick={()=>setOpenMenu(openMenu==="model" ? null : "model")} aria-label="AI model" aria-expanded={openMenu==="model"}>
    <span>{model}</span><ChevronDown size={12}/>
   </button>
   {openMenu==="model" && (
    <div className="composer-menu-popover">
     {["Nexo 1","Nexo Fast","Nexo Reasoning","Nexo Vision"].map(option=>(
      <button type="button" key={option} onClick={()=>{onModelChange(option);setOpenMenu(null)}}><span>{option}</span>{model===option && <Check size={13}/>}</button>
     ))}
    </div>
   )}
  </div>
  <div className="composer-menu">
   <button type="button" className="composer-model" onClick={()=>setOpenMenu(openMenu==="style" ? null : "style")} aria-label="Response style" aria-expanded={openMenu==="style"}>
    <span>{responseStyle}</span><ChevronDown size={12}/>
   </button>
   {openMenu==="style" && (
    <div className="composer-menu-popover">
     {["Concise","Balanced","Detailed"].map(option=>(
      <button type="button" key={option} onClick={()=>{onResponseStyleChange(option);setOpenMenu(null)}}><span>{option}</span>{responseStyle===option && <Check size={13}/>}</button>
     ))}
    </div>
   )}
  </div>
 </div>

 {showPopup && (

  <div className="upload-popup" ref={popupRef}>

   <label>
     <Paperclip size={15}/>
     <span>Add files or images</span>
    <input
     type="file"
      accept=".txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.css,.html,.log,.xml,.yaml,.yml,.ini,.conf,.sql,.py,.java,.c,.cpp,.h,.go,.rs,.php,.rb,.sh,.pdf,.docx,.xlsx,.xls,.pptx,.ppt,.odt,.ods,.odp,.rtf,.epub,text/plain,image/*"
     multiple
     onChange={handleFileUpload}
    />
   </label>

  </div>

 )}

 {(attachmentError || voice.error) && (
   <div className="composer-status" role="status">
    {attachmentError || voice.error}
    <button type="button" onClick={()=>setAttachmentError("")} aria-label="Dismiss message"><X size={12}/></button>
   </div>
 )}

</div>

 )

}

export default InputBox