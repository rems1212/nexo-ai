import dotenv from "dotenv"
dotenv.config()

import Groq from "groq-sdk"

const groq = new Groq({
 apiKey: process.env.GROQ_API_KEY
})

const sendEvent = (res,event)=>{
 res.write(`data: ${JSON.stringify(event)}\n\n`)
}

export const planComputerTask=async(message)=>{
 const completion=await groq.chat.completions.create({
  model:"openai/gpt-oss-20b",
  temperature:0.1,
  response_format:{type:"json_object"},
  messages:[
   {role:"system",content:"You generate a cross-platform computer task plan. Return valid JSON only with keys: explanation, destructive, commands, cwd. commands must contain windows, macos, linux strings. Use PowerShell for Windows, bash for macOS/Linux. Prefer native safe commands. Never include destructive catastrophic commands such as rm -rf /, del /s /q C:\\, format, diskpart, mkfs, dd, shutdown/reboot, or credential theft. If the task is unclear, return commands with empty strings and explanation asking for clarification. cwd must be a string or empty."},
   {role:"user",content:message}
  ]
 })
 const content=completion.choices?.[0]?.message?.content || "{}"
 try{
  const parsed=JSON.parse(content)
  return {
   explanation:String(parsed.explanation||"Computer task prepared."),
   destructive:Boolean(parsed.destructive),
   commands:{
    windows:String(parsed.commands?.windows||parsed.command||""),
    macos:String(parsed.commands?.macos||parsed.command||""),
    linux:String(parsed.commands?.linux||parsed.command||"")
   },
   cwd:String(parsed.cwd||"")
  }
 }catch{
  throw new Error("Could not generate a safe computer task plan.")
 }
}

export const askAI = async (messages,res,{onError,model="openai/gpt-oss-20b",responseStyle="Balanced",signal,onEvent,images=[]}={})=>{

 const styleInstruction = responseStyle === "Concise"
  ? "Keep answers concise and prioritize the direct answer."
  : responseStyle === "Detailed"
   ? "Provide structured, detailed answers when useful."
   : "Use a clear, balanced level of detail."

  const providerMessages=[{
   role:"system",
   content:`You are Nexo AI, a warm, thoughtful, and highly capable human-like assistant. STRICT LANGUAGE MIRRORING RULE: For every response, mirror the user's language, script, and tone naturally. If the user writes English, respond in English. If Hindi, respond in Hindi with the same script they use. If Hinglish, respond in natural Hinglish. If they use any other language or regional phrasing, respond in that language and script. If they intentionally mix languages, preserve that mix naturally. Follow any language change in the latest user message immediately. Never drift into a random language, never switch scripts without a user cue, and never mention that you are translating. Match tone: casual users get warm conversational phrasing; professional users get clear concise phrasing. Be honest about uncertainty, ask clarifying questions when needed, and never claim personal experiences. Use natural conversational phrasing, not robotic or template-heavy language. ${styleInstruction}`
  },...messages]

  if(images.length && providerMessages.length){
   const lastMessage=providerMessages[providerMessages.length-1]
   if(lastMessage?.role==="user"){
    const text=typeof lastMessage.content==="string" ? lastMessage.content : ""
     const visionImages=images.slice(0,3)
     const omitted=images.length-visionImages.length
     const omittedText=omitted>0?`\n\nAdditional ${omitted} image(s) were omitted because the current vision model accepts at most 3 images per request.`:""
    providerMessages[providerMessages.length-1]={
     role:"user",
     content:[
       {type:"text",text:`${text}${omittedText}`},
       ...visionImages.map(image=>({
       type:"image_url",
       image_url:{url:`data:${image.mimetype || "image/png"};base64,${image.buffer.toString("base64")}`}
      }))
     ]
    }
   }
  }

  let completion
  try{
   completion = await groq.chat.completions.create({
    model,
    stream:true,
    messages:providerMessages,
    temperature:0.7
   })
  }catch(error){
   const unavailable=error?.error?.code==="model_not_found"||error?.code==="model_not_found"||/model.*does not exist|model_not_found/i.test(error?.message||"")
   if(unavailable&&images.length&&model!== "qwen/qwen3.8-27b"){
    completion=await groq.chat.completions.create({
     model:"qwen/qwen3.8-27b",
     stream:true,
     messages:providerMessages,
     temperature:0.7
    })
   }else{
    throw error
   }
  }

 let fullReply = ""

 try{
  for await (const chunk of completion) {

   if(signal?.aborted){
    throw new DOMException("Request cancelled","AbortError")
   }

   const content = chunk.choices?.[0]?.delta?.content || ""

   if(content){
    fullReply += content
    const event={type:"delta",content}
    sendEvent(res,event)
    onEvent?.(event)
   }

  }

  return fullReply
 }catch(error){
  if(onError) onError(error)
  throw error
 }

}

