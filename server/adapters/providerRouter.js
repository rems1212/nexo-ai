const PROVIDERS={
 fast:{model:"llama-3.1-8b-instant",timeoutMs:15000},
 reasoning:{model:"openai/gpt-oss-20b",timeoutMs:45000},
 balanced:{model:"openai/gpt-oss-20b",timeoutMs:30000}
}

export const providerRouter={
 resolve(mode="balanced"){
  return PROVIDERS[mode] || PROVIDERS.balanced
 },

 async stream({mode="balanced",messages,onEvent,signal,attempt=0}){
  const primary=this.resolve(mode)
  const fallback=attempt===0 && mode==="fast" ? PROVIDERS.balanced : null
  const active=fallback || primary
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),active.timeoutMs)
  const combinedSignal=signal

  try{
   onEvent({type:"status",status:"started",model:active.model})
   const { askAI }=await import("../services/aiService.js")
    const noopStream={write:()=>{}}
    await askAI(messages,noopStream,{
    model:active.model,
    signal:combinedSignal || controller.signal,
    onEvent
   })
   onEvent({type:"done",model:active.model})
  }catch(error){
   if(error.name==="AbortError"){
    onEvent({type:"cancelled"})
    return
   }

   if(fallback && attempt===0){
    onEvent({type:"fallback",from:primary.model,to:fallback.model})
    return this.stream({mode:"balanced",messages,onEvent,signal,attempt:attempt+1})
   }

   onEvent({type:"error",code:"PROVIDER_FAILURE",message:"The AI provider failed. Please try again."})
  }finally{
   clearTimeout(timeout)
  }
 }
}
