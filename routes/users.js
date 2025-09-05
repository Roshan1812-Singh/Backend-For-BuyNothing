// backend/routes/users.js
const express = require("express");
const router = express.Router();
const { auth } = require("../middleware/auth");
const {
  getUserProfile,
  getUserGroups,
  getUserPosts,
  getUserClaimedPosts,
  searchUsers,
  getUserFeed,
} = require("../controllers/usersController");

router.get("/:id", auth, getUserProfile);
router.get("/:id/groups", auth, getUserGroups);
router.get("/:id/posts", auth, getUserPosts);
router.get("/:id/claimed", auth, getUserClaimedPosts);
router.get("/search", auth, searchUsers);
router.get("/:id/feed", auth, getUserFeed);

module.exports = router;
