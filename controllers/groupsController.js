// backend/controllers/groupsController.js
const Group = require("../models/Group");
const User = require("../models/User");
const Post = require("../models/Post");

// @desc    Create a new group
// @route   POST /api/groups
// @access  Private
exports.createGroup = async (req, res) => {
  try {
    const { name, description, address, coordinates, rules, isPrivate } =
      req.body;

    // Check if group with same name exists in the area
    const existingGroup = await Group.findOne({
      name: { $regex: new RegExp(`^${name}$`, "i") },
      "location.coordinates": {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: coordinates,
          },
          $maxDistance: 5000, // 5km
        },
      },
    });

    if (existingGroup) {
      return res
        .status(400)
        .json({ error: "A group with this name already exists in the area" });
    }

    const group = new Group({
      name,
      description,
      location: {
        type: "Point",
        coordinates: coordinates,
        address: address,
      },
      rules: rules || [
        "Be kind and respectful to all members",
        "No buying, selling, or trading",
        "Keep it local",
      ],
      isPrivate: isPrivate || false,
      admins: [req.user.id],
      members: [req.user.id],
    });

    await group.save();

    // Add group to user's groups array
    await User.findByIdAndUpdate(req.user.id, {
      $push: { groups: group._id },
    });

    res.status(201).json(group);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get all groups near a location
// @route   GET /api/groups
// @access  Public
exports.getGroups = async (req, res) => {
  try {
    const {
      latitude,
      longitude,
      radius = 10000,
      page = 1,
      limit = 20,
      search,
    } = req.query;

    let query = {};

    // Add location filter if coordinates provided
    if (latitude && longitude) {
      query["location.coordinates"] = {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: [parseFloat(longitude), parseFloat(latitude)],
          },
          $maxDistance: parseInt(radius),
        },
      };
    }

    // Add text search if provided
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { "location.address": { $regex: search, $options: "i" } },
      ];
    }

    // Get total count for pagination
    const total = await Group.countDocuments(query);

    // Get groups with pagination
    const groups = await Group.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate("admins", "firstName lastName profilePicture")
      .populate("members", "firstName lastName profilePicture")
      .select("-joinRequests");

    res.json({
      groups,
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / limit),
      totalGroups: total,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get a single group
// @route   GET /api/groups/:id
// @access  Public
exports.getGroup = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id)
      .populate("admins", "firstName lastName profilePicture")
      .populate("members", "firstName lastName profilePicture");

    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    res.json(group);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Update a group
// @route   PUT /api/groups/:id
// @access  Private (Admin only)
exports.updateGroup = async (req, res) => {
  try {
    const {
      name,
      description,
      address,
      coordinates,
      rules,
      isPrivate,
      coverImage,
    } = req.body;

    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Check if user is an admin
    if (!group.admins.includes(req.user.id)) {
      return res
        .status(403)
        .json({ error: "Only admins can update group information" });
    }

    // Update fields
    if (name) group.name = name;
    if (description) group.description = description;
    if (rules) group.rules = rules;
    if (isPrivate !== undefined) group.isPrivate = isPrivate;
    if (coverImage) group.coverImage = coverImage;

    // Update location if provided
    if (address || coordinates) {
      group.location = {
        type: "Point",
        coordinates: coordinates || group.location.coordinates,
        address: address || group.location.address,
      };
    }

    await group.save();

    res.json(group);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Delete a group
// @route   DELETE /api/groups/:id
// @access  Private (Admin only)
exports.deleteGroup = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Check if user is an admin
    if (!group.admins.includes(req.user.id)) {
      return res.status(403).json({ error: "Only admins can delete a group" });
    }

    // Delete all posts in the group
    await Post.deleteMany({ group: group._id });

    // Remove group from all members' groups arrays
    await User.updateMany(
      { groups: group._id },
      { $pull: { groups: group._id } }
    );

    // Delete the group
    await group.remove();

    res.json({ success: true, message: "Group deleted successfully" });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Join a group
// @route   POST /api/groups/:id/join
// @access  Private
exports.joinGroup = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Check if user is already a member
    if (group.members.includes(req.user.id)) {
      return res
        .status(400)
        .json({ error: "You are already a member of this group" });
    }

    // Check if user already has a pending request
    const existingRequest = group.joinRequests.find(
      (request) =>
        request.user.toString() === req.user.id && request.status === "pending"
    );

    if (existingRequest) {
      return res
        .status(400)
        .json({
          error: "You already have a pending request to join this group",
        });
    }

    // If group is private, create a join request
    if (group.isPrivate) {
      group.joinRequests.push({
        user: req.user.id,
        status: "pending",
        requestedAt: Date.now(),
      });

      await group.save();

      res.json({
        success: true,
        message:
          "Join request sent. Please wait for an admin to approve your request.",
        requestStatus: "pending",
      });
    } else {
      // If group is public, add user directly
      group.members.push(req.user.id);

      // Add group to user's groups array
      await User.findByIdAndUpdate(req.user.id, {
        $push: { groups: group._id },
      });

      await group.save();

      res.json({
        success: true,
        message: "Successfully joined the group",
        requestStatus: "approved",
      });
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Leave a group
// @route   POST /api/groups/:id/leave
// @access  Private
exports.leaveGroup = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Check if user is a member
    if (!group.members.includes(req.user.id)) {
      return res
        .status(400)
        .json({ error: "You are not a member of this group" });
    }

    // Check if user is the only admin
    if (group.admins.includes(req.user.id) && group.admins.length === 1) {
      return res
        .status(400)
        .json({
          error:
            "You cannot leave the group as you are the only admin. Please assign another admin first.",
        });
    }

    // Remove user from members
    group.members = group.members.filter(
      (member) => member.toString() !== req.user.id
    );

    // Remove user from admins if applicable
    if (group.admins.includes(req.user.id)) {
      group.admins = group.admins.filter(
        (admin) => admin.toString() !== req.user.id
      );
    }

    // Remove any pending join requests from this user
    group.joinRequests = group.joinRequests.filter(
      (request) => request.user.toString() !== req.user.id
    );

    // Remove group from user's groups array
    await User.findByIdAndUpdate(req.user.id, {
      $pull: { groups: group._id },
    });

    await group.save();

    res.json({ success: true, message: "Successfully left the group" });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get join requests for a group (Admin only)
// @route   GET /api/groups/:id/requests
// @access  Private (Admin only)
exports.getJoinRequests = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id).populate(
      "joinRequests.user",
      "firstName lastName email profilePicture"
    );

    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Check if user is an admin
    if (!group.admins.includes(req.user.id)) {
      return res
        .status(403)
        .json({ error: "Only admins can view join requests" });
    }

    const pendingRequests = group.joinRequests
      .filter((request) => request.status === "pending")
      .map((request) => ({
        id: request._id,
        user: request.user,
        requestedAt: request.requestedAt,
        status: request.status,
      }));

    res.json(pendingRequests);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Approve or reject join request (Admin only)
// @route   POST /api/groups/:id/requests/:requestId
// @access  Private (Admin only)
exports.handleJoinRequest = async (req, res) => {
  try {
    const { action } = req.body; // 'approve' or 'reject'

    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Check if user is an admin
    if (!group.admins.includes(req.user.id)) {
      return res
        .status(403)
        .json({ error: "Only admins can handle join requests" });
    }

    // Find the request
    const request = group.joinRequests.id(req.params.requestId);

    if (!request) {
      return res.status(404).json({ error: "Join request not found" });
    }

    if (action === "approve") {
      // Add user to members
      if (!group.members.includes(request.user)) {
        group.members.push(request.user);

        // Add group to user's groups array
        await User.findByIdAndUpdate(request.user, {
          $push: { groups: group._id },
        });
      }

      request.status = "approved";
    } else if (action === "reject") {
      request.status = "rejected";
    } else {
      return res
        .status(400)
        .json({ error: 'Invalid action. Use "approve" or "reject".' });
    }

    await group.save();

    res.json({
      success: true,
      message: `Join request ${action}d successfully`,
      request: {
        id: request._id,
        status: request.status,
      },
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Add admin to group
// @route   POST /api/groups/:id/admins
// @access  Private (Admin only)
exports.addAdmin = async (req, res) => {
  try {
    const { userId } = req.body;

    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Check if user is an admin
    if (!group.admins.includes(req.user.id)) {
      return res.status(403).json({ error: "Only admins can add new admins" });
    }

    // Check if user is a member of the group
    if (!group.members.includes(userId)) {
      return res
        .status(400)
        .json({
          error: "User must be a member of the group to become an admin",
        });
    }

    // Check if user is already an admin
    if (group.admins.includes(userId)) {
      return res.status(400).json({ error: "User is already an admin" });
    }

    // Add user as admin
    group.admins.push(userId);

    await group.save();

    res.json({ success: true, message: "Admin added successfully" });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Remove admin from group
// @route   DELETE /api/groups/:id/admins/:adminId
// @access  Private (Admin only, but can't remove yourself if you're the last admin)
exports.removeAdmin = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Check if user is an admin
    if (!group.admins.includes(req.user.id)) {
      return res.status(403).json({ error: "Only admins can remove admins" });
    }

    // Check if trying to remove self
    if (req.params.adminId === req.user.id) {
      // Check if user is the last admin
      if (group.admins.length === 1) {
        return res
          .status(400)
          .json({
            error:
              "You cannot remove yourself as you are the only admin. Please assign another admin first.",
          });
      }
    }

    // Remove admin
    group.admins = group.admins.filter(
      (admin) => admin.toString() !== req.params.adminId
    );

    await group.save();

    res.json({ success: true, message: "Admin removed successfully" });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};
