// backend/routes/posts.js
const express = require("express");
const router = express.Router();
const { auth } = require("../middleware/auth");
const {
  createPost,
  getGroupPosts,
  getPost,
  updatePost,
  deletePost,
  claimPost,
  likePost,
  addComment,
  deleteComment,
} = require("../controllers/postsController");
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
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: function (req, file, cb) {
    // Accept images only
    if (!file.originalname.match(/\.(jpg|jpeg|png|gif)$/)) {
      return cb(new Error("Only image files are allowed!"));
    }
    cb(null, true);
  },
});

// Routes
router.post("/", auth, upload.array("images", 5), createPost);
router.get("/group/:groupId", auth, getGroupPosts);
router.get("/:id", auth, getPost);
router.put("/:id", auth, upload.array("images", 5), updatePost);
router.delete("/:id", auth, deletePost);
router.post("/:id/claim", auth, claimPost);
router.post("/:id/like", auth, likePost);
router.post("/:id/comment", auth, addComment);
router.delete("/:postId/comment/:commentId", auth, deleteComment);

module.exports = router;
