import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import mongoose from "mongoose"
import nodemailer from "nodemailer"
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import User from "../models/User.js"
import { jwtSecret } from "../config/auth.js"

const temporaryUserFile = resolve(dirname(fileURLToPath(import.meta.url)),"../data/temporary-users.json")
const loadTemporaryUsers = ()=>{
 try{
  if(!existsSync(temporaryUserFile)) return new Map()
  const entries=JSON.parse(readFileSync(temporaryUserFile,"utf8"))
  return new Map(Array.isArray(entries) ? entries : [])
 }catch(error){
  console.warn(`Could not load temporary users: ${error.message}`)
  return new Map()
 }
}
const temporaryUsers = loadTemporaryUsers()
const saveTemporaryUsers = ()=>{
 try{
  mkdirSync(dirname(temporaryUserFile),{recursive:true})
  writeFileSync(temporaryUserFile,JSON.stringify([...temporaryUsers]),"utf8")
 }catch(error){
  console.warn(`Could not save temporary users: ${error.message}`)
 }
}
const normalizeEmail = (email)=>String(email || "").trim().toLowerCase()
const hashToken = (token)=>createHash("sha256").update(token).digest("hex")

const createToken = (user)=>jwt.sign(
 {sub:String(user._id),email:user.email,name:user.name},
 jwtSecret,
 {expiresIn:"7d"}
)

const createTransporter = ()=>{
 if(!process.env.SMTP_HOST) return null

 return nodemailer.createTransport({
  host:process.env.SMTP_HOST,
  port:Number(process.env.SMTP_PORT || 587),
  secure:process.env.SMTP_SECURE === "true",
  auth:{
   user:process.env.SMTP_USER,
   pass:process.env.SMTP_PASS
  }
 })
}

export const register = async (req,res)=>{
 const name = String(req.body.name || "").trim()
 const email = normalizeEmail(req.body.email)
 const password = String(req.body.password || "")

 if(name.length < 2 || name.length > 80){
  return res.status(400).json({error:"Name must be between 2 and 80 characters."})
 }

 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
  return res.status(400).json({error:"Enter a valid email address."})
 }

 if(password.length < 8 || password.length > 128){
  return res.status(400).json({error:"Password must be between 8 and 128 characters."})
 }

 try{
  const databaseReady = mongoose.connection.readyState === 1
  const existing = databaseReady
   ? await User.findOne({email})
   : temporaryUsers.get(email)

  if(existing) return res.status(409).json({error:"An account with this email already exists."})

  const passwordHash = await bcrypt.hash(password,12)
  const user = databaseReady
   ? await User.create({name,email,passwordHash})
   : {_id:randomUUID(),name,email,passwordHash}

  if(!databaseReady){
   temporaryUsers.set(email,user)
   saveTemporaryUsers()
  }

  return res.status(201).json({
   token:createToken(user),
   user:{id:String(user._id),name:user.name,email:user.email}
  })
 }catch(error){
  console.log("REGISTER ERROR:",error)
  return res.status(500).json({error:"Account creation failed. Please try again."})
 }
}

export const login = async (req,res)=>{
 const email = normalizeEmail(req.body.email)
 const password = String(req.body.password || "")

 if(!email || !password){
  return res.status(400).json({error:"Email and password are required."})
 }

 try{
  const databaseReady = mongoose.connection.readyState === 1
  const user = databaseReady
   ? await User.findOne({email}).select("+passwordHash")
   : temporaryUsers.get(email)

  if(!user) return res.status(401).json({error:"Invalid email or password."})

  const validPassword = await bcrypt.compare(password,user.passwordHash)
  if(!validPassword) return res.status(401).json({error:"Invalid email or password."})

  return res.json({
   token:createToken(user),
   user:{id:String(user._id),name:user.name,email:user.email}
  })
 }catch(error){
  console.log("LOGIN ERROR:",error)
  return res.status(500).json({error:"Sign-in failed. Please try again."})
 }
}

export const forgotPassword = async (req,res)=>{
 const email = normalizeEmail(req.body.email)
 if(!email) return res.status(400).json({error:"Email is required."})

 try{
  const databaseReady = mongoose.connection.readyState === 1
  const user = databaseReady
   ? await User.findOne({email}).select("+passwordResetTokenHash +passwordResetExpires")
   : temporaryUsers.get(email)

  if(user){
   const resetToken = randomBytes(32).toString("hex")
   const resetExpires = new Date(Date.now() + 30 * 60 * 1000)

   user.passwordResetTokenHash = hashToken(resetToken)
   user.passwordResetExpires = resetExpires
   if(databaseReady){
    await user.save()
   }else{
    saveTemporaryUsers()
   }

   const transporter = createTransporter()
   const clientUrl = process.env.CLIENT_URL || "http://localhost:5173"
   const resetUrl = `${clientUrl}/reset-password?token=${encodeURIComponent(resetToken)}&email=${encodeURIComponent(email)}`

   if(transporter){
    await transporter.sendMail({
     from:process.env.SMTP_FROM || process.env.SMTP_USER,
     to:email,
     subject:"Reset your Nexo AI password",
     html:`<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto"><h2>Reset your password</h2><p>We received a request to reset your Nexo AI password.</p><p><a href="${resetUrl}" style="display:inline-block;padding:12px 18px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:8px">Reset password</a></p><p>This link expires in 30 minutes.</p><p>If you did not request this, ignore this email.</p></div>`
    })
   }else{
    console.warn("Password reset requested but SMTP is not configured.")
   }
  }

  return res.json({message:"If that email is registered, a password reset link has been sent."})
 }catch(error){
  console.log("FORGOT PASSWORD ERROR:",error)
  return res.status(500).json({error:"Could not process the request. Please try again."})
 }
}

export const resetPassword = async (req,res)=>{
 const email = normalizeEmail(req.body.email)
 const token = String(req.body.token || "")
 const password = String(req.body.password || "")

 if(!email || !token){
  return res.status(400).json({error:"Invalid reset request."})
 }

 if(password.length < 8 || password.length > 128){
  return res.status(400).json({error:"Password must be between 8 and 128 characters."})
 }

 try{
  const databaseReady = mongoose.connection.readyState === 1
  const user = databaseReady
   ? await User.findOne({email}).select("+passwordHash +passwordResetTokenHash +passwordResetExpires")
   : temporaryUsers.get(email)

  if(!user || !user.passwordResetTokenHash || !user.passwordResetExpires){
   return res.status(400).json({error:"This reset link is invalid or expired."})
  }

  if(new Date(user.passwordResetExpires).getTime() < Date.now()){
   return res.status(400).json({error:"This reset link is invalid or expired."})
  }

  const suppliedHash = hashToken(token)
  const suppliedBuffer = Buffer.from(suppliedHash,"hex")
  const storedBuffer = Buffer.from(user.passwordResetTokenHash,"hex")
  const validToken = suppliedBuffer.length === storedBuffer.length &&
   timingSafeEqual(suppliedBuffer,storedBuffer)

  if(!validToken){
   return res.status(400).json({error:"This reset link is invalid or expired."})
  }

  user.passwordHash = await bcrypt.hash(password,12)
  user.passwordResetTokenHash = undefined
  user.passwordResetExpires = undefined
  if(databaseReady){
   await user.save()
  }else{
   saveTemporaryUsers()
  }

  return res.json({message:"Password updated successfully. You can now sign in."})
 }catch(error){
  console.log("RESET PASSWORD ERROR:",error)
  return res.status(500).json({error:"Could not reset password. Please try again."})
 }
}
