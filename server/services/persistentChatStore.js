import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const serverDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dataDir = path.join(serverDir, "data")
const storePath = path.join(dataDir, "chats.json")
const temporaryPath = `${storePath}.tmp`

export const loadPersistentChats = ()=>{
 try{
  const parsed=JSON.parse(readFileSync(storePath,"utf8"))
  return Array.isArray(parsed) ? parsed : []
 }catch(error){
  if(error.code==="ENOENT") return []
  console.error("Persistent chat store could not be read:",error.message)
  return []
 }
}

export const savePersistentChats=(chats)=>{
 try{
  mkdirSync(dataDir,{recursive:true})
  writeFileSync(temporaryPath,JSON.stringify(chats,null,2),"utf8")
  renameSync(temporaryPath,storePath)
 }catch(error){
  console.error("Persistent chat store could not be saved:",error.message)
 }
}
