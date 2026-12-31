const SYSTEM_ALIASES={
 recycle_bin:["recycle bin","recycle-bin","trash","rubbish bin","dustbin"],
 pictures:["pictures","picture","photos","photo"],
 downloads:["downloads","download","download folder"],
 documents:["documents","document","docs","document folder"]
}

const normalize=(value)=>String(value||"").toLowerCase().replace(/[’']/g,"").replace(/\s+/g," ").trim()

const hasOpenCue=(message)=>{
 return /\b(open|show|launch|go to|browse)\b/i.test(message) ||
  /\b(khol|kholo|chalu|chalau|dikhao|dikha|start)\b/i.test(message)
}

const extractFileTarget=(message)=>{
 const match=message.match(/(?:open\s+(?:the\s+)?file\s+|file\s+(?:open\s+)?|open\s+(?:the\s+)?)(.+)$/i)
 if(!match) return null

 let target=match[1]
  .replace(/^(?:named|called)\s+/i,"")
  .replace(/[.!?]+$/,"")
  .trim()
  .replace(/^["'`]|["'`]$/g,"")

 if(!target || /(?:&&|\|\||;|`|\$\(|\beval\b|\bcmd\b|\bpowershell\b)/i.test(target)) return null
 if(/^[a-z]:[\\/]/i.test(target) || /^\\\\|^\/\//.test(target)) return null
 if(target.split(/[\\/]+/).some(part=>part===".." || part===".")) return null
 if(/[\r\n\0]/.test(target)) return null
 if(!/^[\w .()[\]-]+(?:[\\/][\w .()[\]-]+)*$/u.test(target)) return null

 return target.replace(/\\/g,"/")
}

export const detectLocalIntent=(message)=>{
 const text=String(message||"").trim()
 if(!text || !hasOpenCue(text)) return null

 const normalized=normalize(text)
 for(const [target,aliases] of Object.entries(SYSTEM_ALIASES)){
  if(aliases.some(alias=>normalized.includes(alias))){
   const labels={
    recycle_bin:"Recycle Bin",
    pictures:"Pictures",
    downloads:"Downloads",
    documents:"Documents"
   }
   return {
    kind:"system",
    target,
    label:`Open ${labels[target]}`,
    confidence:"high"
   }
  }
 }

 const fileTarget=extractFileTarget(text)
 if(fileTarget){
  return {
   kind:"file",
   target:fileTarget,
   label:`Open ${fileTarget}`,
   confidence:"medium",
   candidates:true
  }
 }

 return null
}

