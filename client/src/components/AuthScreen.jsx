import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, LockKeyhole, Mail, MessageSquareText, Send, ShieldCheck, Sparkles, User } from "lucide-react"
import { API_BASE_URL } from "../services/api"
import "../styles/auth-premium.css"

const logoUrl = `${import.meta.env.BASE_URL}logo.png`

const initialReset = ()=>{
 const params = new URLSearchParams(window.location.search)
 return {
  token:params.get("token") || "",
  email:params.get("email") || ""
 }
}

function AuthScreen({onAuthenticated}) {
 const resetFromUrl = useMemo(initialReset,[])
 const [mode,setMode] = useState(resetFromUrl.token ? "reset" : "login")
 const [name,setName] = useState("")
 const [email,setEmail] = useState(resetFromUrl.email)
 const [password,setPassword] = useState("")
 const [confirmPassword,setConfirmPassword] = useState("")
 const [showPassword,setShowPassword] = useState(false)
 const [error,setError] = useState("")
 const [success,setSuccess] = useState("")
 const [loading,setLoading] = useState(false)
 const passwordStrength = useMemo(()=>{
  let score=0
  if(password.length>=8) score++
  if(/[A-Z]/.test(password)&&/[a-z]/.test(password)) score++
  if(/\d/.test(password)) score++
  if(/[^A-Za-z0-9]/.test(password)) score++
  return score
 },[password])

 useEffect(()=>{
  if(resetFromUrl.token){
   window.history.replaceState({},document.title,window.location.pathname)
  }
 },[resetFromUrl.token])

 const switchMode = (nextMode)=>{
  setMode(nextMode)
  setError("")
  setSuccess("")
  setPassword("")
  setConfirmPassword("")
 }

 const submit = async (event)=>{
  event.preventDefault()
  setError("")
  setSuccess("")

  if(mode === "register" && password !== confirmPassword){
   setError("Passwords do not match.")
   return
  }

  if(mode === "reset" && password !== confirmPassword){
   setError("Passwords do not match.")
   return
  }

  setLoading(true)

  try{
   const endpoint = mode === "forgot"
    ? "/api/auth/forgot-password"
    : mode === "reset"
     ? "/api/auth/reset-password"
     : `/api/auth/${mode}`

   const body = mode === "forgot"
    ? {email}
    : mode === "reset"
     ? {email,password,token:resetFromUrl.token}
     : mode === "register"
      ? {name,email,password}
      : {email,password}

   const res = await fetch(`${API_BASE_URL}${endpoint}`,{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body)
   })
   const data = await res.json()

   if(!res.ok){
    if(res.status === 401){
     throw new Error(mode === "login"
      ? "Incorrect email or password. Check your details and try again."
      : data.error || "Authentication failed.")
    }
    throw new Error(data.error || "Authentication failed.")
   }

   if(mode === "forgot"){
    setSuccess(data.message)
    return
   }

   if(mode === "reset"){
    setSuccess(data.message)
    setPassword("")
    setConfirmPassword("")
    window.setTimeout(()=>switchMode("login"),1800)
    return
   }

   localStorage.setItem("nexo-token",data.token)
   localStorage.setItem("nexo-user",JSON.stringify(data.user))
   onAuthenticated(data.user)
  }catch(authError){
   setError(authError.message)
  }finally{
   setLoading(false)
  }
 }

 const heading = mode === "login"
  ? "Welcome back"
  : mode === "register"
   ? "Create your account"
   : mode === "forgot"
    ? "Reset your password"
    : "Choose a new password"

 const description = mode === "login"
  ? "Sign in to continue your private AI workspace."
  : mode === "register"
   ? "Build a secure workspace for smarter conversations."
   : mode === "forgot"
    ? "Enter your email and we'll send a secure reset link."
    : "Create a strong password you don't use elsewhere."

 return(
  <div className="auth-shell">
   <section className="auth-showcase">
    <div className="auth-grid" />
    <div className="auth-orb auth-orb-one" />
    <div className="auth-orb auth-orb-two" />
    <div className="auth-brand">
     <span className="auth-brand-mark"><img src={logoUrl} alt="Nexo AI" /></span>
     <span>NEXO AI</span>
     <span className="auth-brand-pill">WORKSPACE</span>
    </div>

    <div className="auth-showcase-copy">
     <span className="auth-eyebrow">INTRODUCING NEXO AI</span>
     <h1>Turn ideas into<br/><span>clear action.</span></h1>
     <p>Your private AI workspace for focused thinking, sharper answers, and work that moves forward.</p>
    </div>

    <div className="auth-product-preview" aria-hidden="true">
     <div className="auth-preview-topbar">
      <span className="auth-preview-dots"><i/><i/><i/></span>
      <span className="auth-preview-title"><Sparkles size={13}/> Nexo workspace</span>
      <span className="auth-preview-status"><i/>Live</span>
     </div>
     <div className="auth-preview-content">
      <div className="auth-preview-message user">
       <span>Give me a clear plan for my product launch.</span>
      </div>
      <div className="auth-preview-message ai">
       <span className="auth-preview-ai-icon"><Sparkles size={13}/></span>
       <div>
        <strong>Here's a focused plan</strong>
        <p>Define the audience, launch the landing page, and validate demand with a small pilot.</p>
        <div className="auth-preview-checks">
         <span><Check size={11}/> Audience</span>
         <span><Check size={11}/> Messaging</span>
         <span><Check size={11}/> Launch</span>
        </div>
       </div>
      </div>
     </div>
     <div className="auth-preview-composer">
      <span>Ask anything...</span>
      <i><Send size={13}/></i>
     </div>
    </div>

    <div className="auth-showcase-footer">
     <span><ShieldCheck size={14}/> Private workspace</span>
     <span><MessageSquareText size={14}/> Built for real conversations</span>
    </div>
   </section>

   <main className="auth-main">
    <button className="auth-mobile-brand" onClick={()=>switchMode("login")} type="button"><img src={logoUrl} alt="" />NEXO AI</button>
    <div className="auth-card">
     {mode !== "login" && (
      <button type="button" className="auth-back" onClick={()=>switchMode(mode === "forgot" || mode === "reset" ? "login" : "login")}>
       <ArrowLeft size={16}/> Back to sign in
      </button>
     )}

     <div className="auth-heading">
      <span className="auth-heading-icon">
       {mode === "forgot" || mode === "reset" ? <LockKeyhole size={22}/> : mode === "register" ? <User size={22}/> : <img src={logoUrl} alt="" />}
      </span>
      <h2>{heading}</h2>
      <p>{description}</p>
     </div>

     <form onSubmit={submit} className="auth-form">
      {mode === "register" && (
       <label>
        <span>Full name</span>
        <div className="auth-input-wrap"><User size={17}/><input value={name} onChange={event=>setName(event.target.value)} autoComplete="name" placeholder="Your name" required /></div>
       </label>
      )}

      {mode !== "reset" && (
       <label>
        <span>Email address</span>
        <div className="auth-input-wrap"><Mail size={17}/><input type="email" value={email} onChange={event=>setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" required /></div>
       </label>
      )}

      {(mode === "login" || mode === "register" || mode === "reset") && (
       <label>
        <span>{mode === "reset" ? "New password" : "Password"}</span>
        <div className="auth-input-wrap"><LockKeyhole size={17}/><input type={showPassword ? "text" : "password"} value={password} onChange={event=>setPassword(event.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "login" ? "Enter your password" : "Minimum 8 characters"} minLength="8" required /><button type="button" className="password-toggle" onClick={()=>setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
       </label>
      )}

      {(mode === "register" || mode === "reset") && password && (
       <div className="password-strength">
        <div className="password-strength-bars">
         {[1,2,3,4].map(level=><span key={level} className={passwordStrength>=level ? "active" : ""}/>)}
        </div>
        <span>{passwordStrength<=1 ? "Weak" : passwordStrength===2 ? "Fair" : passwordStrength===3 ? "Good" : "Strong"}</span>
       </div>
      )}

      {(mode === "register" || mode === "reset") && (
       <label>
        <span>Confirm password</span>
        <div className="auth-input-wrap"><LockKeyhole size={17}/><input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} autoComplete="new-password" placeholder="Re-enter password" minLength="8" required /></div>
       </label>
      )}

      {mode === "login" && (
       <button type="button" className="forgot-link" onClick={()=>switchMode("forgot")}>Forgot password?</button>
      )}

      {error && <div className="auth-alert error">{error}</div>}
      {success && <div className="auth-alert success">{success}</div>}

      <button type="submit" className="auth-primary" disabled={loading}>
       {loading ? <><span className="auth-spinner"/>Please wait...</> : mode === "login" ? "Sign in" : mode === "register" ? "Create account" : mode === "forgot" ? "Send reset link" : "Update password"}
       {!loading && <ArrowRight size={17}/>}
      </button>
     </form>

     {(mode === "login" || mode === "register") && (
      <div className="auth-switch">
       {mode === "login" ? "New to Nexo AI?" : "Already have an account?"}
        <button type="button" className="auth-switch-link" onClick={()=>switchMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create account" : "Sign in"}</button>
      </div>
     )}

     <div className="auth-trust"><ShieldCheck size={14}/> Secure authentication · Your data stays private</div>
    </div>
   </main>
  </div>
 )
}

export default AuthScreen
