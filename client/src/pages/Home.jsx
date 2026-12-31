import Sidebar from "../components/Sidebar"
import ChatWindow from "../components/ChatWindow"
import "../styles/layout.css"

function Home(){

 return(

  <div className="layout">

   <Sidebar />

   <ChatWindow />

  </div>

 )

}

export default Home