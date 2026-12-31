import { createHmac, randomBytes } from "node:crypto"

const approvalTokens=new Map()

export const securityService={
 createApproval(action){
  const token=randomBytes(24).toString("hex")
  approvalTokens.set(token,{action,expiresAt:Date.now()+5*60*1000})
  return token
 },

 consumeApproval(token,action){
  const entry=approvalTokens.get(token)
  if(!entry || entry.expiresAt<Date.now() || entry.action!==action) return false
  approvalTokens.delete(token)
  return true
 },

 signWebhook(payload,secret){
  return createHmac("sha256",secret).update(JSON.stringify(payload)).digest("hex")
 },

 redact(text){
  return String(text)
   .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,"[REDACTED EMAIL]")
   .replace(/\b\d{10,}\b/g,"[REDACTED NUMBER]")
 }
}
