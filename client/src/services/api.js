const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000"

const getToken = ()=>localStorage.getItem("nexo-token")

const getAuthUser = ()=>{
 try{
  return JSON.parse(localStorage.getItem("nexo-user") || "null")
 }catch{
  return null
 }
}

export const apiRequest = async (path,{headers={},...options}={})=>{
 const token = getToken()
 const res = await fetch(`${API_BASE_URL}${path}`,{
  ...options,
  headers:{
   ...(token ? {"Authorization":`Bearer ${token}`} : {}),
   ...headers
  }
 })

 if(res.status === 401 && token){
  localStorage.removeItem("nexo-token")
  localStorage.removeItem("nexo-user")
  window.dispatchEvent(new CustomEvent("nexo:session-expired"))
 }

 return res
}

export {API_BASE_URL,getToken,getAuthUser}
