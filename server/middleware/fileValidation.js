const MAGIC_SIGNATURES=[
 {extension:"pdf",bytes:[0x25,0x50,0x44,0x46]},
 {extension:"png",bytes:[0x89,0x50,0x4e,0x47]},
 {extension:"jpg",bytes:[0xff,0xd8,0xff]},
 {extension:"gif",bytes:[0x47,0x49,0x46,0x38]},
 {extension:"webp",bytes:[0x52,0x49,0x46,0x46]},
 {extension:"zip",bytes:[0x50,0x4b,0x03,0x04]},
 {extension:"rtf",text:"{\\rtf"}
]

const startsWith=(buffer,bytes)=>bytes.every((byte,index)=>buffer[index]===byte)

export const validateAttachments=(req,res,next)=>{
 const files=req.files || (req.file?[req.file]:[])
 const invalid=[]

 for(const file of files){
  const lower=file.originalname.toLowerCase()
  const type=file.mimetype || ""
  const buffer=file.buffer || Buffer.alloc(0)
  const ext=lower.includes(".") ? lower.slice(lower.lastIndexOf(".")+1) : ""
  const image=type.startsWith("image/")
  const document=/^(pdf|docx|xlsx|xls|pptx|ppt|odt|ods|odp|rtf|epub)$/.test(ext)
  const text=/^(txt|md|csv|json|js|jsx|ts|tsx|css|html|log|xml|yaml|yml|ini|conf|sql|py|java|c|cpp|h|go|rs|php|rb|sh)$/.test(ext)

  if(!image && !document && !text){
   invalid.push(`${file.originalname}: unsupported file type`)
   continue
  }

  if(file.size > 10*1024*1024){
   invalid.push(`${file.originalname}: exceeds the 10 MB limit`)
   continue
  }

  const signature=MAGIC_SIGNATURES.find(item=>item.extension===ext)
  if(signature){
   const matches=signature.bytes
    ? startsWith(buffer,signature.bytes)
    : buffer.subarray(0,signature.text.length).toString("ascii")===signature.text
   if(!matches){
    invalid.push(`${file.originalname}: file content does not match the .${ext} format`)
   }
  }

  if(image && buffer.length===0){
   invalid.push(`${file.originalname}: image is empty`)
  }
 }

 if(invalid.length){
  return res.status(415).json({
   error:"Attachment validation failed.",
   details:invalid
  })
 }

 next()
}
