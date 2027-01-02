import { useState, useEffect } from "react"
import Sidebar from "./components/Sidebar"
import ChatWindow from "./components/ChatWindow"
import AuthScreen from "./components/AuthScreen"
import {API_BASE_URL,apiRequest,getAuthUser,getToken} from "./services/api"
import "./App.css"

function App(){

 const [user,setUser] = useState(()=>getAuthUser())
 const [messages,setMessages] = useState([])
 const [chats,setChats] = useState([])
 const [currentChatId,setCurrentChatId] = useState(null)
 const [sidebarOpen,setSidebarOpen] = useState(()=>window.innerWidth>1050)
 const [activePage,setActivePage] = useState(null)
 const [storageHealth,setStorageHealth]=useState(null)
 const [storageModeNotice,setStorageModeNotice]=useState("")

 useEffect(()=>{
  const viewport=window.visualViewport
  const updateViewport=()=>{
   if(window.innerWidth>760 || !viewport){
    document.documentElement.style.removeProperty("--app-height")
    document.documentElement.style.removeProperty("--app-offset-top")
    return
   }
   document.documentElement.style.setProperty("--app-height",`${viewport.height}px`)
   document.documentElement.style.setProperty("--app-offset-top",`${viewport.offsetTop}px`)
  }
  updateViewport()
  viewport?.addEventListener("resize",updateViewport)
  viewport?.addEventListener("scroll",updateViewport)
  window.addEventListener("resize",updateViewport)
  return ()=>{
   viewport?.removeEventListener("resize",updateViewport)
   viewport?.removeEventListener("scroll",updateViewport)
   window.removeEventListener("resize",updateViewport)
   document.documentElement.style.removeProperty("--app-height")
   document.documentElement.style.removeProperty("--app-offset-top")
  }
 },[])

 // 🔹 Load chats on start


  const loadChats = async () => {

 try{

   const res = await apiRequest("/api/chat")
   if(!res.ok) throw new Error("Could not load chats")
  const data = await res.json()

  if(Array.isArray(data)){
   setChats(data)
  }

 }catch(err){
  console.log("Load chats error:",err)
 }

}

 useEffect(()=>{
  if(getToken()) loadChats()

 },[])

 useEffect(()=>{
  let active=true
  const loadHealth=async()=>{
   try{
    const res=await fetch(`${API_BASE_URL}/api/health`)
    if(!res.ok) return
    const data=await res.json()
    if(active){
     setStorageHealth(data)
     setStorageModeNotice(data.storageMode==="memory" ? "Temporary storage — chat backup recommended" : "")
    }
   }catch{
    if(active) setStorageHealth({storageMode:"unavailable"})
   }
  }
  loadHealth()
  const timer=window.setInterval(loadHealth,30000)
  return()=>{active=false;window.clearInterval(timer)}
 },[])

 useEffect(()=>{
  const handleSessionExpired=()=>{
   setUser(null)
   setMessages([])
   setChats([])
   setCurrentChatId(null)
  }
  window.addEventListener("nexo:session-expired",handleSessionExpired)
  return ()=>window.removeEventListener("nexo:session-expired",handleSessionExpired)
 },[])

 const logout = ()=>{
  localStorage.removeItem("nexo-token")
  localStorage.removeItem("nexo-user")
  setUser(null)
  setMessages([])
  setChats([])
  setCurrentChatId(null)
 }

 if(!user){
  return <AuthScreen onAuthenticated={(authenticatedUser)=>{
   setUser(authenticatedUser)
   loadChats()
  }} />
 }

 // 🔹 New Chat
 const newChat = ()=>{
  setMessages([])
  setCurrentChatId(null)
 }

 // 🔹 Delete current chat
 const clearChat = async () => {

  if(!currentChatId) return

  const confirmDelete = window.confirm("Delete this chat?")
  if(!confirmDelete) return

  try{

   await apiRequest(`/api/chat/${currentChatId}`,{
    method:"DELETE"
   })

   setChats(prev => prev.filter(chat => chat._id !== currentChatId))

   setMessages([])
   setCurrentChatId(null)

  }catch(err){

   console.log("Delete chat error:",err)

  }

 }

 // 🔹 Clear full history
 const clearHistory = async ()=>{

  const confirmDelete = window.confirm("Delete all chat history?")
  if(!confirmDelete) return

  try{

   await apiRequest("/api/chat/clear/all",{
    method:"DELETE"
   })

   setChats([])
   setMessages([])
   setCurrentChatId(null)

  }catch(err){
   console.log(err)
  }

 }

 // 🔹 Open chat from sidebar
 const openChat = (chat) => {

  if(!chat) return

  let msgs = []

  if(Array.isArray(chat.messages)){

   msgs = chat.messages.map(m => ({
    sender: m.sender || (m.role === "user" ? "user" : "ai"),
    text: m.text || m.content || "",
    localAction:m.localAction || null,
    localActionStatus:m.localActionStatus || "pending"
   }))

  }

  setMessages(msgs)

  setCurrentChatId(chat._id || chat.id || null)

 }

 return(

  <div className="app">

   {storageHealth?.storageMode==="memory" && !storageHealth?.persistentFallback && (
    <div className="storage-banner" role="status">
      <span><strong>{storageModeNotice || "Temporary chat storage."}</strong> Chats may be lost when the server restarts.</span>
     <button onClick={async()=>{
      try{
       const res=await apiRequest("/api/chat/backup")
       if(!res.ok) throw new Error("Backup download failed")
       const blob=await res.blob()
       const url=URL.createObjectURL(blob)
       const link=document.createElement("a")
       link.href=url
       link.download="nexo-chat-backup.json"
       link.click()
       URL.revokeObjectURL(url)
      }catch(error){
       window.alert(error.message)
      }
     }}>Download chat backup</button>
    </div>
   )}

   <video autoPlay loop muted className="video-bg">
    <source src="./168502-839220724_medium.mp4" type="video/mp4" />
   </video>

   {sidebarOpen && (
    <button className="sidebar-mobile-overlay" onClick={()=>setSidebarOpen(false)} aria-label="Close sidebar"/>
   )}

   <Sidebar
    chats={chats}
    newChat={newChat}
    clearChat={clearChat}
    openChat={openChat}
    sidebarOpen={sidebarOpen}
    clearHistory={clearHistory}
    user={user}
    logout={logout}
    currentChatId={currentChatId}
    activePage={activePage}
    setActivePage={setActivePage}
   />

   <ChatWindow
    messages={messages}
    setMessages={setMessages}
    saveChat={() => loadChats()}
    toggleSidebar={()=>setSidebarOpen(!sidebarOpen)}
    sidebarOpen={sidebarOpen}
    currentChatId={currentChatId}
    setCurrentChatId={setCurrentChatId}
    activePage={activePage}
    setActivePage={setActivePage}
    chats={chats}
   />

  </div>

 )

}

export default App