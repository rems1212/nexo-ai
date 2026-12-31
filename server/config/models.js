export const MODEL_CAPABILITIES={
 "Nexo 1":{
  providerModel:"openai/gpt-oss-20b",
  supportsVision:false,
  supportsDocuments:true,
  maxFileSize:10*1024*1024,
  maxFiles:10
 },
 "Nexo Fast":{
  providerModel:"llama-3.1-8b-instant",
  supportsVision:false,
  supportsDocuments:true,
  maxFileSize:10*1024*1024,
  maxFiles:10
 },
 "Nexo Reasoning":{
  providerModel:"openai/gpt-oss-20b",
  supportsVision:false,
  supportsDocuments:true,
  maxFileSize:10*1024*1024,
  maxFiles:10
 },
 "Nexo Vision":{
  providerModel:process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b",
  supportsVision:true,
  supportsDocuments:true,
  maxFileSize:10*1024*1024,
  maxFiles:10
 }
}

export const resolveModel=(requested,files=[])=>{
 const requestedName=MODEL_CAPABILITIES[requested] ? requested : "Nexo 1"
 const hasImages=files.some(file=>file.mimetype?.startsWith("image/"))
 const hasDocuments=files.some(file=>!file.mimetype?.startsWith("image/"))
 const capability=MODEL_CAPABILITIES[requestedName]

 if(hasImages && !capability.supportsVision){
  return {
   name:"Nexo Vision",
   capability:MODEL_CAPABILITIES["Nexo Vision"],
   autoSwitched:true,
   reason:"The selected model cannot read images, so Nexo switched to the vision model."
  }
 }

 if(hasDocuments && !capability.supportsDocuments){
  return {
   name:"Nexo 1",
   capability:MODEL_CAPABILITIES["Nexo 1"],
   autoSwitched:true,
   reason:"The selected model cannot read documents, so Nexo switched to a document-capable model."
  }
 }

 return {name:requestedName,capability,autoSwitched:false,reason:null}
}
