import sharp from "sharp"
import { PDFDocument, degrees, rgb, StandardFonts } from "pdf-lib"

const rotate=(text)=>{
 const match=text.match(/(?:rotate|turn)\s+(?:by\s+)?(\d+)\s*(?:degrees?|deg)?/i)
 return match?Number(match[1]):null
}
const resize=(text)=>{
 const match=text.match(/(?:resize|scale)\s+(?:to\s+)?(\d+)\s*[x×]\s*(\d+)/i)
 return match?{width:Number(match[1]),height:Number(match[2])}:null
}
const pageNumbers=(text)=>{
 const match=text.match(/(?:delete|remove)\s+(?:pages?\s*)?([0-9,\s-]+)/i)
 if(!match)return[]
 return [...new Set(match[1].split(/[,\s]+/).flatMap(part=>{
  const range=part.match(/^(\d+)-(\d+)$/)
  if(range)return Array.from({length:Number(range[2])-Number(range[1])+1},(_,index)=>Number(range[1])+index)
  return /^\d+$/.test(part)?[Number(part)]:[]
 }))].filter(number=>number>0)
}
const addText=(text)=>{
 const match=text.match(/(?:add|overlay|insert)\s+(?:text\s+)?["“](.+?)["”]/i)
 return match?match[1]:null
}

export const editImage=async(buffer,instruction)=>{
 let pipeline=sharp(buffer,{failOn:"error"}).rotate()
 const angle=rotate(instruction)
 const size=resize(instruction)
 if(angle!==null) pipeline=pipeline.rotate(angle)
 if(size) pipeline=pipeline.resize(size.width,size.height,{fit:"inside"})
 if(/grayscale|black and white|grey/i.test(instruction)) pipeline=pipeline.grayscale()
 if(/flip horizontally|mirror/i.test(instruction)) pipeline=pipeline.flop()
 if(/flip vertically/i.test(instruction)) pipeline=pipeline.flip()
 if(/blur/i.test(instruction)) pipeline=pipeline.blur(5)
 if(/contrast/i.test(instruction)) pipeline=pipeline.linear(1.15,-10)
 if(/bright/i.test(instruction)) pipeline=pipeline.modulate({brightness:1.15})
 if(/sharpen/i.test(instruction)) pipeline=pipeline.sharpen()
 return pipeline.png({compressionLevel:8}).toBuffer()
}

export const editPdf=async(buffer,instruction)=>{
 const pdf=await PDFDocument.load(buffer,{updateMetadata:false})
 const angle=rotate(instruction)
 const deletes=pageNumbers(instruction)
 const text=addText(instruction)
 if(deletes.length){
  const indexes=new Set(deletes.map(number=>number-1))
  for(let index=pdf.getPages().length-1;index>=0;index--) if(indexes.has(index)) pdf.removePage(index)
 }
 if(angle!==null) for(const page of pdf.getPages()) page.setRotation(degrees((page.getRotation().angle+angle)%360))
 if(text){
  const font=await pdf.embedFont(StandardFonts.Helvetica)
  const page=pdf.getPages()[0]
  if(page) page.drawText(text,{x:40,y:40,size:12,font,color:rgb(0,0,0)})
 }
 if(angle===null&&!deletes.length&&!text) throw new Error("Unsupported PDF edit. Use rotate, delete pages, or add text.")
 return pdf.save()
}

export const editFile=async(file,instruction)=>{
 const lower=file.originalname.toLowerCase()
 if(/\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(lower)||file.mimetype?.startsWith("image/")){
  return {buffer:await editImage(file.buffer,instruction),mime:"image/png",name:`edited-${file.originalname.replace(/\.[^.]+$/,"")}.png`}
 }
 if(lower.endsWith(".pdf")) return {buffer:await editPdf(file.buffer,instruction),mime:"application/pdf",name:`edited-${file.originalname}`}
 throw new Error("Local editing currently supports images and PDFs only.")
}
