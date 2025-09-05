// backend/controllers/postsController.js
const Post = require("../models/Post");
const User = require("../models/User");
const Group = require("../models/Group");

// @desc    Create a new post
// @route   POST /api/posts
// @access  Private
exports.createPost = async (req, res) => {
  try {
    const { title, description, type, category, location, tags, groupId } =
      req.body;

    // Validate group exists and user is a member
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    if (
      !group.members.includes(req.user.id) &&
      !group.admins.includes(req.user.id)
    ) {
      return res
        .status(403)
        .json({ error: "You must be a member of this group to post" });
    }

    const post = new Post({
      title,
      description,
      type,
      category,
      location,
      tags: tags || [],
      author: req.user.id,
      group: groupId,
      images: req.files ? req.files.map((file) => file.path) : [],
    });

    await post.save();

    // Add post to user's posts array
    await User.findByIdAndUpdate(req.user.id, {
      $push: { posts: post._id },
    });

    res.status(201).json(post);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get all posts in a group
// @route   GET /api/posts/group/:groupId
// @access  Private
exports.getGroupPosts = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { page = 1, limit = 20, type, category, search } = req.query;

    // Validate group exists and user is a member
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    if (
      !group.members.includes(req.user.id) &&
      !group.admins.includes(req.user.id)
    ) {
      return res
        .status(403)
        .json({ error: "You must be a member of this group to view posts" });
    }

    // Build query
    let query = { group: groupId, isAvailable: true };

    if (type) {
      query.type = type;
    }

    if (category) {
      query.category = category;
    }

    if (search) {
      query.$text = { $search: search };
    }

    // Get total count for pagination
    const total = await Post.countDocuments(query);

    // Get posts with pagination
    const posts = await Post.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate("author", "firstName lastName profilePicture")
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

// @desc    Get a single post
// @route   GET /api/posts/:id
// @access  Private
exports.getPost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate("author", "firstName lastName profilePicture bio")
      .populate("claimedBy", "firstName lastName profilePicture")
      .populate("group", "name");

    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    // Check if user is a member of the group
    const group = await Group.findById(post.group._id);
    if (
      !group.members.includes(req.user.id) &&
      !group.admins.includes(req.user.id)
    ) {
      return res
        .status(403)
        .json({
          error: "You must be a member of this group to view this post",
        });
    }

    res.json(post);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Update a post
// @route   PUT /api/posts/:id
// @access  Private
exports.updatePost = async (req, res) => {
  try {
    const { title, description, location, tags } = req.body;

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    // Check if user is the author
    if (post.author.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ error: "Not authorized to update this post" });
    }

    // Update fields
    if (title) post.title = title;
    if (description) post.description = description;
    if (location) post.location = location;
    if (tags) post.tags = tags;

    // Handle images if provided
    if (req.files && req.files.length > 0) {
      post.images = [...post.images, ...req.files.map((file) => file.path)];
    }

    post.updatedAt = Date.now();

    await post.save();

    res.json(post);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Delete a post
// @route   DELETE /api/posts/:id
// @access  Private
exports.deletePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    // Check if user is the author or admin
    const group = await Group.findById(post.group);
    const isAdmin = group.admins.includes(req.user.id);

    if (post.author.toString() !== req.user.id && !isAdmin) {
      return res
        .status(403)
        .json({ error: "Not authorized to delete this post" });
    }

    await post.remove();

    // Remove post from user's posts array
    await User.findByIdAndUpdate(post.author, {
      $pull: { posts: post._id },
    });

    res.json({ success: true, message: "Post deleted successfully" });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Claim a post
// @route   POST /api/posts/:id/claim
// @access  Private
exports.claimPost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    // Check if post is already claimed
    if (!post.isAvailable) {
      return res
        .status(400)
        .json({ error: "This post has already been claimed" });
    }

    // Check if user is trying to claim their own post
    if (post.author.toString() === req.user.id) {
      return res.status(400).json({ error: "You cannot claim your own post" });
    }

    // Mark post as claimed
    post.isAvailable = false;
    post.claimedBy = req.user.id;
    post.claimedAt = Date.now();

    await post.save();

    res.json({ success: true, message: "Post claimed successfully", post });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Like a post
// @route   POST /api/posts/:id/like
// @access  Private
exports.likePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    // Check if user already liked the post
    const likeIndex = post.likes.findIndex(
      (like) => like.user.toString() === req.user.id
    );

    if (likeIndex === -1) {
      // Add like
      post.likes.push({ user: req.user.id });
    } else {
      // Remove like
      post.likes.splice(likeIndex, 1);
    }

    await post.save();

    res.json({ success: true, likes: post.likes.length });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Add comment to post
// @route   POST /api/posts/:id/comment
// @access  Private
exports.addComment = async (req, res) => {
  try {
    const { text } = req.body;

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    const newComment = {
      user: req.user.id,
      text,
    };

    post.comments.unshift(newComment);
    await post.save();

    // Populate user data in the comment
    const commentWithUser = await Post.findById(post._id)
      .select("comments")
      .populate("comments.user", "firstName lastName profilePicture")
      .then((post) => post.comments[0]);

    res.status(201).json(commentWithUser);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Delete comment
// @route   DELETE /api/posts/:postId/comment/:commentId
// @access  Private
exports.deleteComment = async (req, res) => {
  try {
    const post = await Post.findById(req.params.postId);

    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    // Get comment
    const comment = post.comments.find(
      (comment) => comment._id.toString() === req.params.commentId
    );

    if (!comment) {
      return res.status(404).json({ error: "Comment not found" });
    }

    // Check if user is the comment author or post author or admin
    const isCommentAuthor = comment.user.toString() === req.user.id;
    const isPostAuthor = post.author.toString() === req.user.id;
    const group = await Group.findById(post.group);
    const isAdmin = group.admins.includes(req.user.id);

    if (!isCommentAuthor && !isPostAuthor && !isAdmin) {
      return res
        .status(403)
        .json({ error: "Not authorized to delete this comment" });
    }

    // Remove comment
    post.comments = post.comments.filter(
      (comment) => comment._id.toString() !== req.params.commentId
    );

    await post.save();

    res.json({ success: true, message: "Comment deleted successfully" });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};
