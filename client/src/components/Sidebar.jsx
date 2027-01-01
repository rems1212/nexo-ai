import { useMemo, useState } from "react"
import { Archive, Code2, Compass, FolderKanban, LayoutGrid, LogOut, MessageSquare, Plus, Search, Trash2 } from "lucide-react"
import "../components/Sidebar.css"

const logoUrl = `${import.meta.env.BASE_URL}logo.png`

function Sidebar({
 chats,
 newChat,
 clearChat,
 openChat,
 sidebarOpen,
 clearHistory,
 user,
 logout,
 currentChatId,
 activePage,
 setActivePage
}){
 const [query,setQuery] = useState("")
 const [sidebarMenuOpen,setSidebarMenuOpen] = useState(false)
 const filteredChats = useMemo(()=>chats.filter(chat=>{
  const title = chat.title || chat.messages?.[0]?.content || ""
  return title.toLowerCase().includes(query.toLowerCase())
 }),[chats,query])

 return(
  <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
   <div className="sidebar-brand">
    <span className="sidebar-brand-mark"><img src={logoUrl} alt="Nexo AI logo"/></span>
    <div><strong>Nexo AI</strong><small>Personal workspace</small></div>
   </div>

   <nav className="sidebar-nav">
    <button className={!activePage ? "active" : ""} onClick={()=>setActivePage(null)}><MessageSquare size={16}/><span>Chats</span></button>
    <button className={activePage==="explore" ? "active" : ""} onClick={()=>setActivePage("explore")}><Compass size={16}/><span>Explore</span></button>
    <button className={activePage==="projects" ? "active" : ""} onClick={()=>setActivePage("projects")}><FolderKanban size={16}/><span>Projects</span></button>
    <button className={activePage==="code" ? "active" : ""} onClick={()=>setActivePage("code")}><Code2 size={16}/><span>Code workspace</span></button>
    <button className={activePage==="library" ? "active" : ""} onClick={()=>setActivePage("library")}><LayoutGrid size={16}/><span>Library</span></button>
   </nav>

   <button className="sidebar-new-chat" onClick={newChat}>
    <Plus size={17}/><span>New chat</span>
   </button>

   <div className="sidebar-search">
    <Search size={15}/>
    <input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search chats" aria-label="Search chats"/>
   </div>

   <div className="sidebar-history">
    <div className="sidebar-section-title"><span>Recent chats</span></div>

    {filteredChats.length > 0 ? filteredChats.map((chat,index)=>{
     const title = chat.title || chat.messages?.[0]?.content?.slice(0,50) || "New Chat"

     return(
      <button
       key={chat._id || index}
       className={`sidebar-chat-item ${currentChatId === chat._id ? "active" : ""}`}
       onClick={()=>openChat(chat)}
      >
       <MessageSquare size={15}/>
       <span>{title}</span>
      </button>
     )
    }) : (
     <div className="sidebar-empty">
      <MessageSquare size={22}/>
      <strong>{query ? "No matching chats" : "No chats yet"}</strong>
      <span>{query ? "Try another search term." : "Start a new conversation."}</span>
     </div>
    )}
   </div>

   <div className="sidebar-actions">
    <button className="sidebar-more" onClick={()=>setSidebarMenuOpen(!sidebarMenuOpen)} aria-label="Chat options" aria-expanded={sidebarMenuOpen}>
     <span>•••</span>
    </button>
    {sidebarMenuOpen && (
     <div className="sidebar-action-menu">
      <button onClick={()=>{clearChat();setSidebarMenuOpen(false)}} disabled={!currentChatId} title={!currentChatId ? "No current chat to delete." : "Delete the current chat"}><Trash2 size={14}/><span>Delete current chat</span></button>
      <button onClick={()=>{clearHistory();setSidebarMenuOpen(false)}} disabled={chats.length===0} title={chats.length===0 ? "No chat history to clear." : "Clear all chat history"}><Archive size={14}/><span>Clear history</span></button>
     </div>
    )}
   </div>

   {user && (
    <div className="sidebar-profile">
     <span className="sidebar-avatar">{user.name?.charAt(0)?.toUpperCase() || "U"}</span>
     <div className="sidebar-profile-copy"><strong title={user.name}>{user.name}</strong><small title={user.email}>{user.email}</small></div>
     <button onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={16}/></button>
    </div>
   )}
  </aside>
 )
}

export default Sidebar
