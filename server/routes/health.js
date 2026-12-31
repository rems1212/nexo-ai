import express from "express"
import { storageState } from "../config/db.js"

const router=express.Router()
const startedAt=Date.now()

router.get("/",(_req,res)=>{
 const storageMode=storageState.mode==="mongo" ? "mongo" : "memory"
 const response={
  ok:true,
  storageMode,
  mongoConnected:storageState.mongoConnected,
  persistentFallback:true,
  uptimeSec:Math.floor((Date.now()-startedAt)/1000)
 }

 if(storageMode==="memory" && process.env.NODE_ENV==="production"){
  response.warning="Production is using temporary memory storage. MongoDB is required for durable chat data."
 }

 res.json(response)
})

export default router
