// backend/routes/groups.js
const express = require("express");
const router = express.Router();
const { auth } = require("../middleware/auth");
const {
  createGroup,
  getGroups,
  getGroup,
  updateGroup,
  deleteGroup,
  joinGroup,
  leaveGroup,
  getJoinRequests,
  handleJoinRequest,
  addAdmin,
  removeAdmin,
} = require("../controllers/groupsController");

router.post("/", auth, createGroup);
router.get("/", getGroups);
router.get("/:id", getGroup);
router.put("/:id", auth, updateGroup);
router.delete("/:id", auth, deleteGroup);
router.post("/:id/join", auth, joinGroup);
router.post("/:id/leave", auth, leaveGroup);
router.get("/:id/requests", auth, getJoinRequests);
router.post("/:id/requests/:requestId", auth, handleJoinRequest);
router.post("/:id/admins", auth, addAdmin);
router.delete("/:id/admins/:adminId", auth, removeAdmin);

module.exports = router;
