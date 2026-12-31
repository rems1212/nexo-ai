import multer from "multer"

const supportedTextTypes = new Set([
 "text/plain",
 "text/csv",
 "text/html",
 "text/markdown",
 "application/json",
 "application/javascript",
 "text/javascript"
])

const supportedImageTypes = new Set([
 "image/png",
 "image/jpeg",
 "image/gif",
 "image/webp"
])

const supportedDocumentTypes = new Set([
 "application/pdf",
 "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
 "application/vnd.ms-excel",
 "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
 "application/vnd.ms-powerpoint",
 "application/vnd.openxmlformats-officedocument.presentationml.presentation",
 "application/vnd.oasis.opendocument.text",
 "application/vnd.oasis.opendocument.spreadsheet",
 "application/vnd.oasis.opendocument.presentation",
 "application/rtf",
 "text/rtf"
])

const storage = multer.memoryStorage()

const fileFilter = (_req,file,cb)=>{
 const extension = file.originalname.toLowerCase()
 const supportedExtension = /\.(txt|md|csv|json|js|jsx|ts|tsx|css|html|log|xml|yaml|yml|ini|conf|sql|py|java|c|cpp|h|go|rs|php|rb|sh)$/i.test(extension)
 const supportedImageExtension = /\.(png|jpe?g|gif|webp|bmp|tiff?|svg|heic|heif|avif)$/i.test(extension)
 const supportedDocumentExtension = /\.(pdf|docx|xlsx|xls|pptx|ppt|odt|ods|odp|rtf|epub)$/i.test(extension)

 if(supportedTextTypes.has(file.mimetype) || supportedExtension || supportedImageTypes.has(file.mimetype) || supportedImageExtension || supportedDocumentTypes.has(file.mimetype) || supportedDocumentExtension){
  cb(null,true)
  return
 }

 cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE","Unsupported file type"))
}

const upload = multer({
 storage,
 fileFilter,
 limits:{
   fileSize:10 * 1024 * 1024,
   files:10
 }
})

export default upload