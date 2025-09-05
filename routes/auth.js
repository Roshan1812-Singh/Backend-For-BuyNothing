// backend/routes/auth.js
const express = require("express");
const router = express.Router();
const {
  register,
  login,
  getMe,
  updateProfile,
} = require("../controllers/authController");
const { auth } = require("../middleware/auth");

// Public routes
router.post("/register", register);
router.post("/login", login);

// Private routes
router.get("/me", auth, getMe);
router.put("/profile", auth, updateProfile);

module.exports = router;
