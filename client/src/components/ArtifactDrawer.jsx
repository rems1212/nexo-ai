import { useState } from "react"
import { Check, Copy, Download, X } from "lucide-react"

const formatFromTitle = (title="")=>{
 const match=title.match(/\.([a-z0-9]+)$/i)
 return match?.[1]?.toLowerCase() || "txt"
}

function ArtifactDrawer({artifact,onClose,onPatchSelection,onSave}) {
 const [tab,setTab]=useState("preview")
 const [copied,setCopied]=useState(false)
 const [copyError,setCopyError]=useState("")
 const [downloadFormat,setDownloadFormat]=useState(formatFromTitle(artifact.title))
 const getSelectedText=()=>window.getSelection()?.toString().trim() || ""

 const copy=async ()=>{
  try{
   await navigator.clipboard.writeText(artifact.content)
   setCopied(true)
   setCopyError("")
   setTimeout(()=>setCopied(false),1400)
  }catch{
   setCopyError("Clipboard access is unavailable. Select the artifact text and copy it manually.")
  }
 }

 const download=()=>{
  const mime=downloadFormat==="csv"
   ? "text/csv"
   : downloadFormat==="html"
    ? "text/html"
    : downloadFormat==="md"
     ? "text/markdown"
     : "text/plain"
  const blob=new Blob([artifact.content],{type:`${mime};charset=utf-8`})
  const url=URL.createObjectURL(blob)
  const link=document.createElement("a")
  link.href=url
  link.download=`nexo-artifact.${downloadFormat}`
  link.click()
  URL.revokeObjectURL(url)
 }

 return(
  <aside className="artifact-canvas artifact-drawer">
   <div className="artifact-canvas-head">
    <div><span>ARTIFACT</span><strong>{artifact.title}</strong></div>
    <div>
     <button onClick={onSave} aria-label="Save artifact to library">Save</button>
     <button onClick={onClose} aria-label="Close artifact"><X size={14}/></button>
    </div>
   </div>

   <div className="artifact-tabs">
    <button className={tab==="preview"?"active":""} onClick={()=>setTab("preview")}>Preview</button>
    <button className={tab==="code"?"active":""} onClick={()=>setTab("code")}>Code</button>
   </div>

   <div className="artifact-content">
    {tab==="preview" ? (
     artifact.language==="html" ? (
      <iframe title="HTML artifact preview" sandbox="" srcDoc={artifact.content}/>
     ) : artifact.language==="markdown" ? (
      <div className="artifact-markdown">{artifact.content}</div>
     ) : (
      <pre><code>{artifact.content}</code></pre>
     )
    ) : (
     <pre><code>{artifact.content}</code></pre>
    )}
   </div>

   <div className="artifact-actions">
    <button onClick={copy}>{copied?<Check size={14}/>:<Copy size={14}/>} Copy</button>
     {copyError && <small role="status">{copyError}</small>}
    <select value={downloadFormat} onChange={event=>setDownloadFormat(event.target.value)} aria-label="Download format">
     <option value="md">.md</option>
     <option value="csv">.csv</option>
     <option value="txt">.txt</option>
     <option value="html">.html</option>
    </select>
    <button onClick={download}><Download size={14}/> Download</button>
    <button onClick={()=>onPatchSelection(getSelectedText())} disabled={!getSelectedText()} title={!getSelectedText() ? "Select text in the artifact first." : "Patch the selected text"}>Patch selection</button>
   </div>
  </aside>
 )
}

export default ArtifactDrawer
