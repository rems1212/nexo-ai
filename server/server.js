    import dotenv from "dotenv"
    dotenv.config()
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                
    import express from "express"
    import cors from "cors"
    import multer from "multer"
    import helmet from "helmet"
    import mongoose from "mongoose"
    import { randomUUID } from "node:crypto"
    
    import chatRoutes from "./routes/chatRoutes.js"
    import authRoutes from "./routes/authRoutes.js"
    import healthRoutes from "./routes/health.js"
    
    import connectDB, { storageState } from "./config/db.js"
    import rateLimit from "express-rate-limit"

    const storageReady=await connectDB()
    if(!storageReady && process.env.NODE_ENV==="production"){
     throw new Error("Production requires MongoDB. In-memory fallback is disabled.")
    }


    const app = express()   

    app.disable("x-powered-by")
    app.use(helmet({
     crossOriginResourcePolicy:{policy:"cross-origin"}
    }))

    app.use((req,res,next)=>{
     req.traceId=req.headers["x-trace-id"] || randomUUID()
     res.setHeader("X-Trace-Id",req.traceId)
     res.on("finish",()=>{
      console.log(JSON.stringify({
       traceId:req.traceId,
       method:req.method,
       path:req.originalUrl,
       status:req.statusCode,
       durationMs:Date.now()-req.startTime
      }))
     })
     req.startTime=Date.now()
     next()
    })

   

// async function searchInternet(query){

//  const res = await axios.post(
//   "https://api.tavily.com/search",
//   {
//    api_key: process.env.TAVILY_API_KEY,
//    query: query,
//    search_depth: "basic",
//    max_results: 5
//   }
//  )

//  return res.data.results
// }


const limiter = rateLimit({
 windowMs: 15 * 60 * 1000, // 15 minutes
 max: 100, // max 100 requests per IP
 message: {
  error: "Too many requests, please try again later."
 },
 standardHeaders: true,
 legacyHeaders: false
})

const authLimiter = rateLimit({
 windowMs:15 * 60 * 1000,
 max:20,
 standardHeaders:true,
 legacyHeaders:false,
 message:{error:"Too many authentication attempts. Please try again later."}
})

    app.use(cors({
     origin:(origin,callback)=>{
      const allowed=(process.env.CLIENT_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173,https://rems1212.github.io")
       .split(",").map(item=>item.trim()).filter(Boolean)
      if(!origin || allowed.includes(origin)) return callback(null,true)
      return callback(new Error("Not allowed by CORS"))
     },
     allowedHeaders:["Content-Type","Authorization"],
     exposedHeaders:["X-Chat-Id"]
    }))
    app.use(express.json({limit:"50kb"}))
    app.use(express.urlencoded({extended:false,limit:"50kb"}))
    app.use("/api", limiter)

    app.use("/api/health",healthRoutes)
    app.get("/health",(_req,res)=>res.redirect(307,"/api/health"))

    app.use("/uploads",express.static("uploads"))

    app.use("/api/auth", authLimiter, authRoutes)
    app.use("/api/chat", chatRoutes)
    

    app.get("/", (req,res)=>{
    res.send("AI Chatbot Server Running")
    })

    app.use((error,req,res,next)=>{
     if(error instanceof multer.MulterError){
      const message = error.code === "LIMIT_FILE_SIZE"
       ? "File is too large. Maximum size is 2 MB."
       : error.code==="LIMIT_UNEXPECTED_FILE"
        ? "Unsupported file type."
        : error.code==="LIMIT_FILE_SIZE"
         ? "File is too large. Maximum size is 10 MB."
         : "Invalid file upload."
      return res.status(400).json({error:message})
     }

     console.error(error)
     return res.status(500).json({error:"Unexpected server error."})
    })

    

    const PORT = Number(process.env.PORT || 5000)

    app.listen(PORT,()=>{
    console.log(`Server running on ${PORT}`)
    })