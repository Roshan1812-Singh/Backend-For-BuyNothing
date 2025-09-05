// backend/routes/messages.js
const express = require("express");
const router = express.Router();
const { auth } = require("../middleware/auth");
const {
  sendMessage,
  getMessages,
  getConversation,
  getUnreadCount,
  deleteMessage,
} = require("../controllers/messagesController");
const multer = require("multer");
const path = require("path");

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

router.post("/", auth, upload.array("attachments", 3), sendMessage);
router.get("/", auth, getMessages);
router.get("/conversation/:userId", auth, getConversation);
router.get("/unread", auth, getUnreadCount);
router.delete("/:id", auth, deleteMessage);

module.exports = router;
