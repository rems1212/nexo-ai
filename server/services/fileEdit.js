import sharp from "sharp"
import { PDFDocument, degrees, rgb, StandardFonts } from "pdf-lib"
import { PDFParse } from "pdf-parse"

const parsePageNumbers=(text)=>{
 const match=text.match(/(?:delete|remove)\s+(?:pages?\s*)?([0-9,\s-]+)/i)
 if(!match) return []
 return [...new Set(match[1].split(/[,\s]+/).flatMap(part=>{
  const range=part.match(/^(\d+)-(\d+)$/)
  if(range) return Array.from({length:Number(range[2])-Number(range[1])+1},(_,index)=>Number(range[1])+index)
  return /^\d+$/.test(part)?[Number(part)]:[]
 }))].filter(number=>number>0)
}

const parseRotate=(text)=>{
 const match=text.match(/(?:rotate|turn)\s+(?:by\s+)?(\d+)\s*(?:degrees?|deg)?/i)
 return match?Number(match[1]):null
}

const parseResize=(text)=>{
 const match=text.match(/(?:resize|scale)\s+(?:to\s+)?(\d+)\s*[x×]\s*(\d+)/i)
 return match?{width:Number(match[1]),height:Number(match[2])}:null
}

const parseAddText=(text)=>{
 const match=text.match(/(?:add|overlay|insert)\s+(?:text\s+)?["“](.+?)["”]/i)
 return match?match[1]:null
}

export const editImage=async(buffer,instruction)=>{
 let pipeline=sharp(buffer,{failOn:"error"}).rotate()
 const rotate=parseRotate(instruction)
 const resize=parseResize(instruction)
 if(rotate!==null) pipeline=pipeline.rotate(rotate)
 if(resize) pipeline=pipeline.resize(resize.width,resize.height,{fit:"inside"})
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
 const pages=pdf.getPages()
 const rotate=parseRotate(instruction)
 const deletePages=parsePageNumbers(instruction)
 if(deletePages.length){
  const indexes=new Set(deletePages.map(number=>number-1))
  for(let index=pages.length-1;index>=0;index--){
   if(indexes.has(index)) pdf.removePage(index)
  }
 }
 if(rotate!==null){
  for(const page of pdf.getPages()) page.setRotation(degrees((page.getRotation().angle+rotate)%360))
 }
 const addText=parseAddText(instruction)
 if(addText){
  const font=await pdf.embedFont(StandardFonts.Helvetica)
  const page=pdf.getPages()[0]
  if(page) page.drawText(addText,{x:40,y:40,size:12,font,color:rgb(0,0,0)})
 }
 if(!rotate && !deletePages.length && !addText){
  const parser=new PDFParse({data:buffer})
  let text=""
  try{text=(await parser.getText()).text}catch{}
  finally{await parser.destroy()}
  if(!text.trim()) throw new Error("PDF has no readable text for a transformed edit.")
  const output=await PDFDocument.create()
  const font=await output.embedFont(StandardFonts.Helvetica)
  const lines=text.slice(0,120000).split(/\s+/).reduce((result,word)=>{
   const last=result[result.length-1]||""
   if(`${last} ${word}`.length>85) result.push(word)
   else result[result.length-1]=last?`${last} ${word}`:word
   return result
  },[])
  let page=output.addPage([612,792])
  let y=750
  for(const line of lines){
   if(y<40){page=output.addPage([612,792]);y=750}
   page.drawText(line,{x:40,y,size:10,font,color:rgb(0,0,0)})
   y-=14
  }
  return output.save()
 }
 return pdf.save()
}

export const editFile=async(file,instruction)=>{
 const lower=file.originalname.toLowerCase()
 if(/\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(lower)||file.mimetype?.startsWith("image/")){
  const buffer=await editImage(file.buffer,instruction)
  return {buffer,mime:"image/png",name:`edited-${file.originalname.replace(/\.[^.]+$/,"")}.png`}
 }
 if(lower.endsWith(".pdf")){
  const buffer=await editPdf(file.buffer,instruction)
  return {buffer,mime:"application/pdf",name:`edited-${file.originalname}`}
 }
 throw new Error("Editing currently supports images and PDFs only.")
}
