import mongoose from "mongoose";
import dns from "node:dns";

export const storageState={
  mode:"memory",
  mongoConfigured:false,
  mongoConnected:false,
  lastCheckedAt:null,
  lastError:null,
  retryCount:0
}

const delay=(ms)=>new Promise(resolve=>setTimeout(resolve,ms))

const connectOnce=async(mongoUri)=>{
  if(mongoUri.startsWith("mongodb+srv://")){
   const configuredResolvers=process.env.DNS_SERVERS
    ? process.env.DNS_SERVERS.split(",").map(server=>server.trim()).filter(Boolean)
    : ["1.1.1.1","8.8.8.8"]
   dns.setServers(configuredResolvers)
  }
  await mongoose.connect(mongoUri,{serverSelectionTimeoutMS:15000})
}

export const getStorageMode=()=>storageState.mode

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI || process.env.Mongo_URI;
  storageState.mongoConfigured=Boolean(mongoUri)
  storageState.lastCheckedAt=new Date().toISOString()

  if(!mongoUri){
   console.warn("MONGO_URI is not configured. Using temporary in-memory chats.")
    storageState.mode="memory"
    storageState.lastError="MONGO_URI is not configured"
   return false
  }

  const attempts=Math.max(1,Number(process.env.MONGO_RETRY_ATTEMPTS || 3))
  const retryDelay=Math.max(1000,Number(process.env.MONGO_RETRY_DELAY_MS || 5000))

  for(let attempt=1;attempt<=attempts;attempt++){
   storageState.retryCount=attempt-1
   storageState.lastCheckedAt=new Date().toISOString()
   try{
    await connectOnce(mongoUri)
    storageState.mode="mongo"
    storageState.mongoConnected=true
    storageState.lastError=null
    console.log("MongoDB connected")
    return true
   }catch(error){
    storageState.lastError=error.message
    storageState.mongoConnected=false
    storageState.mode="memory"
    if(attempt<attempts){
     console.warn(`MongoDB attempt ${attempt}/${attempts} failed: ${error.message}. Retrying in ${retryDelay}ms.`)
     await delay(retryDelay)
    }
  }
  }

  console.warn(`MongoDB unavailable after ${attempts} attempts. ${storageState.lastError}`)
  return false
};

export default connectDB;