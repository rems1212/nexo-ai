export const ingestionContract={
 async extract(file){
  return {
   documentId:file.documentId || file.originalname,
   fileName:file.originalname,
   mimeType:file.mimetype,
   text:file.buffer?.toString("utf8").slice(0,12000) || ""
  }
 },

 chunk(text,{chunkSize=1200,overlap=150}={}){
  const chunks=[]
  for(let start=0;start<text.length;start+=chunkSize-overlap){
   const content=text.slice(start,start+chunkSize)
   chunks.push({content,startOffset:start,endOffset:start+content.length})
  }
  return chunks
 },

 async retrieve({query,documentIds=[],limit=5}){
  return {
   query,
   documentIds,
   limit,
   citations:[]
  }
 }
}
