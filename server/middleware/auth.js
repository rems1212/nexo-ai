import jwt from "jsonwebtoken"
import { jwtSecret } from "../config/auth.js"

export const requireAuth = (req,res,next)=>{
 const authorization = req.headers.authorization || ""
 const token = authorization.startsWith("Bearer ")
  ? authorization.slice(7)
  : null

 if(!token){
  return res.status(401).json({error:"Please sign in to continue."})
 }

 try{
  req.user = jwt.verify(token,jwtSecret)
  return next()
 }catch{
  return res.status(401).json({error:"Your session has expired. Please sign in again."})
 }
}
