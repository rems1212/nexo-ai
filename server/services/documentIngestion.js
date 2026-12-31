import JSZip from "jszip"
import mammoth from "mammoth"
import { PDFParse } from "pdf-parse"
import * as XLSX from "xlsx"
import { spawn } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const ingestionJobs=new Map()

const stripXml=(xml)=>String(xml||"")
 .replace(/<[^>]+>/g," ")
 .replace(/&amp;/g,"&")
 .replace(/&lt;/g,"<")
 .replace(/&gt;/g,">")
 .replace(/&quot;/g,'"')
 .replace(/&#39;/g,"'")
 .replace(/\s+/g," ")
 .trim()

const rtfText=(buffer)=>{
 const text=buffer.toString("utf8")
 return text
  .replace(/\\'([0-9a-fA-F]{2})/g,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
  .replace(/\\u(-?\d+)\??/g,(_,code)=>String.fromCodePoint(parseInt(code,10)+65536))
  .replace(/\\par[d]?/g,"\n")
  .replace(/\\tab/g,"\t")
  .replace(/\\[a-z]+\d* ?/gi,"")
  .replace(/[{}]/g,"")
  .replace(/\r/g,"")
  .trim()
}

const runCommand=(command,args)=>new Promise(resolve=>{
 const child=spawn(command,args,{shell:false})
 let stdout=""
 let stderr=""
 child.stdout.on("data",chunk=>stdout+=chunk)
 child.stderr.on("data",chunk=>stderr+=chunk)
 child.on("error",()=>resolve({ok:false,error:`${command} is not available`}))
 child.on("close",code=>resolve({ok:code===0,stdout,stderr}))
})

const libreOfficeExtract=async(file)=>{
 const dir=await mkdtemp(join(tmpdir(),"nexo-lo-"))
 try{
  const input=join(dir,file.originalname)
  await writeFile(input,file.buffer)
  const result=await runCommand("libreoffice",["--headless","--convert-to","txt:Text","--outdir",dir,input])
  if(!result.ok) return null
  const output=join(dir,`${file.originalname.replace(/\.[^.]+$/,"")}.txt`)
  try{
   const text=await readFile(output,"utf8")
   return text.slice(0,120000)
  }catch{
   return null
  }

 }finally{
  await rm(dir,{recursive:true,force:true})
 }
}

const ocrExtract=async(file)=>{
  const dir=await mkdtemp(join(tmpdir(),"nexo-ocr-"))
  try{
   const input=join(dir,file.originalname)
   await writeFile(input,file.buffer)
   const lower=file.originalname.toLowerCase()
   const result=lower.endsWith(".pdf")
    ? await runCommand("pdftoppm",[input,join(dir,"page"),"-jpeg","-r","150"])
    : await runCommand("tesseract",[input,"stdout","-l","eng"])
   if(!result.ok) return null
   if(!lower.endsWith(".pdf")){
    return result.stdout.slice(0,120000)
   }
   const {readdir}=await import("node:fs/promises")
   const pageFiles=(await readdir(dir)).filter(name=>/^page-\d+\.jpg$/.test(name)).sort()
   const outputs=[]
   for(const page of pageFiles){
    const pageResult=await runCommand("tesseract",[join(dir,page),"stdout","-l","eng"])
    if(pageResult.ok) outputs.push(pageResult.stdout)
   }
   return outputs.join("\n\n").slice(0,120000) || null
  }finally{
   await rm(dir,{recursive:true,force:true})
  }
}

const extractPptx=async(buffer)=>{
 const zip=await JSZip.loadAsync(buffer)
 const slides=Object.keys(zip.files)
  .filter(name=>/^ppt\/slides\/slide\d+\.xml$/.test(name))
  .sort((a,b)=>Number(a.match(/slide(\d+)/)?.[1])-Number(b.match(/slide(\d+)/)?.[1]))
 const sections=[]
 for(let index=0;index<slides.length;index++){
  const xml=await zip.files[slides[index]].async("string")
  const text=stripXml(xml)
  sections.push({index:index+1,title:`Slide ${index+1}`,text})
 }
 return sections
}

const extractOdt=async(buffer)=>{
 const zip=await JSZip.loadAsync(buffer)
 const xml=await zip.file("content.xml")?.async("string")
 if(!xml) throw new Error("ODT content.xml is missing")
 const text=stripXml(xml)
 return [{index:1,title:"Document",text}]
}

export const ingestDocument=async(file,onStatus)=>{
 const id=`${Date.now()}-${Math.random().toString(36).slice(2,8)}`
 const job={id,status:"uploaded",name:file.originalname,metadata:[],error:null}
 ingestionJobs.set(id,job)

 const update=(status,extra={})=>{
  Object.assign(job,{status,...extra})
  onStatus?.({...job})
 }

 update("parsing")
 try{
  const lower=file.originalname.toLowerCase()
  let sections=[]
  let method="native"

  if(lower.endsWith(".pdf")){
   const parser=new PDFParse({data:file.buffer})
   try{
    const result=await parser.getText()
    sections=result.text
     .split(/\f/)
     .filter(Boolean)
     .map((text,index)=>({index:index+1,title:`Page ${index+1}`,text:text.trim()}))
   }finally{await parser.destroy()}
  }else if(lower.endsWith(".docx")){
   const result=await mammoth.extractRawText({buffer:file.buffer})
   sections=[{index:1,title:"Document",text:result.value}]
  }else if(/\.(xlsx|xls)$/i.test(lower)){
   const workbook=XLSX.read(file.buffer,{type:"buffer"})
   sections=workbook.SheetNames.map((name,index)=>({
    index:index+1,
    title:`Sheet: ${name}`,
    text:XLSX.utils.sheet_to_csv(workbook.Sheets[name],{blankrows:false})
   }))
  }else if(lower.endsWith(".pptx")){
   sections=await extractPptx(file.buffer)
  }else if(lower.endsWith(".ppt")){
   const text=await libreOfficeExtract(file)
   sections=text ? [{index:1,title:"Presentation",text}] : []
   method="libreoffice"
  }else if(lower.endsWith(".odt")||lower.endsWith(".ods")||lower.endsWith(".odp")){
   sections=await extractOdt(file.buffer)
  }else if(lower.endsWith(".rtf")){
   sections=[{index:1,title:"Document",text:rtfText(file.buffer)}]
   method="rtf"
  }else if(lower.endsWith(".epub")){
   throw new Error("EPUB extraction is not implemented. Convert the file to PDF, DOCX, or TXT.")
  }else{
   sections=[{index:1,title:"Document",text:file.buffer.toString("utf8").replace(/\0/g,"")}]
  }

  if(!sections.some(section=>section.text.trim())){
   const fallback=await libreOfficeExtract(file)
   if(fallback) sections=[{index:1,title:"Document",text:fallback}]
   method="libreoffice"
  }

  if(!sections.some(section=>section.text.trim())){
   const fallback=await ocrExtract(file)
   if(fallback) sections=[{index:1,title:"Document",text:fallback}]
   method="ocr"
  }

  if(lower.endsWith(".ppt") && !sections.some(section=>section.text.trim())){
   throw new Error("Legacy PPT extraction requires LibreOffice. Install LibreOffice or convert the file to PPTX/PDF.")
  }

  if(!sections.some(section=>section.text.trim())){
   throw new Error("No readable text was found. OCR may be required for scanned content.")
  }

  const text=sections.map(section=>section.text).join("\n\n").slice(0,120000)
  update("ready",{text,metadata:sections.map(({index,title})=>({index,title})),method})
  return job
 }catch(error){
  update("failed",{error:error.message})
  return job
 }
}
