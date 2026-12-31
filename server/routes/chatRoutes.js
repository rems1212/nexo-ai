import express from "express"
import { chatWithAI, getChats, clearAllChats, deleteSingleChat, downloadChatBackup, editUploadedFile } from "../controllers/chatController.js"
import upload from "../middleware/upload.js"
import { validateAttachments } from "../middleware/fileValidation.js"
import { requireAuth } from "../middleware/auth.js"


const router = express.Router()

router.use(requireAuth)

router.post("/", upload.array("files"), validateAttachments, chatWithAI)
router.post("/edit", upload.single("file"), validateAttachments, editUploadedFile)


router.get("/", getChats)
router.get("/backup", downloadChatBackup)

router.delete("/clear/all", clearAllChats)

router.delete("/:id", deleteSingleChat)

export default router