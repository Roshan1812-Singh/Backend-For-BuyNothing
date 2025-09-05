// backend/controllers/usersController.js
const User = require("../models/User");
const Group = require("../models/Group");
const Post = require("../models/Post");

// @desc    Get user profile
// @route   GET /api/users/:id
// @access  Private
exports.getUserProfile = async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select("-password")
      .populate("groups", "name location")
      .populate("posts", "title type category createdAt isAvailable");

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json(user);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get user's groups
// @route   GET /api/users/:id/groups
// @access  Private
exports.getUserGroups = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).populate(
      "groups",
      "name description location coverImage membersCount"
    );

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Add members count to each group
    const groups = await Promise.all(
      user.groups.map(async (group) => {
        const membersCount = await User.countDocuments({ groups: group._id });
        return {
          ...group.toObject(),
          membersCount,
        };
      })
    );

    res.json(groups);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get user's posts
// @route   GET /api/users/:id/posts
// @access  Private
exports.getUserPosts = async (req, res) => {
  try {
    const { page = 1, limit = 20, type, category } = req.query;

    let query = { author: req.params.id };

    if (type) {
      query.type = type;
    }

    if (category) {
      query.category = category;
    }

    // Get total count for pagination
    const total = await Post.countDocuments(query);

    // Get posts with pagination
    const posts = await Post.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate("group", "name")
      .populate("claimedBy", "firstName lastName profilePicture");

    res.json({
      posts,
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / limit),
      totalPosts: total,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get user's claimed posts
// @route   GET /api/users/:id/claimed
// @access  Private
exports.getUserClaimedPosts = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    // Get total count for pagination
    const total = await Post.countDocuments({ claimedBy: req.params.id });

    // Get posts with pagination
    const posts = await Post.find({ claimedBy: req.params.id })
      .sort({ claimedAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate("author", "firstName lastName profilePicture")
      .populate("group", "name");

    res.json({
      posts,
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / limit),
      totalPosts: total,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Search users
// @route   GET /api/users/search
// @access  Private
exports.searchUsers = async (req, res) => {
  try {
    const { q, groupId, page = 1, limit = 20 } = req.query;

    if (!q) {
      return res.status(400).json({ error: "Search query is required" });
    }

    let query = {
      $or: [
        { firstName: { $regex: q, $options: "i" } },
        { lastName: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
      ],
    };

    // Filter by group if groupId is provided
    if (groupId) {
      query.groups = groupId;
    }

    // Get total count for pagination
    const total = await User.countDocuments(query);

    // Get users with pagination
    const users = await User.find(query)
      .select("firstName lastName email profilePicture bio")
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    res.json({
      users,
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / limit),
      totalUsers: total,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get user's activity feed
// @route   GET /api/users/:id/feed
// @access  Private
exports.getUserFeed = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    // Get user's groups
    const user = await User.findById(req.params.id).select("groups");
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Get posts from user's groups
    const posts = await Post.find({
      group: { $in: user.groups },
      isAvailable: true,
    })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate("author", "firstName lastName profilePicture")
      .populate("group", "name")
      .populate("claimedBy", "firstName lastName profilePicture");

    // Get total count for pagination
    const total = await Post.countDocuments({
      group: { $in: user.groups },
      isAvailable: true,
    });

    res.json({
      posts,
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / limit),
      totalPosts: total,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};
