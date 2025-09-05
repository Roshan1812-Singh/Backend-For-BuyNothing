// backend/controllers/messagesController.js
const Message = require("../models/Message");
const User = require("../models/User");
const Post = require("../models/Post");

// @desc    Send a message
// @route   POST /api/messages
// @access  Private
exports.sendMessage = async (req, res) => {
  try {
    const { recipientId, postId, content } = req.body;

    // Validate recipient exists
    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({ error: "Recipient not found" });
    }

    // Validate post if provided
    let post = null;
    if (postId) {
      post = await Post.findById(postId);
      if (!post) {
        return res.status(404).json({ error: "Post not found" });
      }

      // Check if sender is either the author or the claimedBy user
      if (
        post.author.toString() !== req.user.id &&
        post.claimedBy.toString() !== req.user.id
      ) {
        return res
          .status(403)
          .json({
            error: "You can only message about posts you authored or claimed",
          });
      }

      // Check if recipient is either the author or the claimedBy user
      if (
        post.author.toString() !== recipientId &&
        post.claimedBy.toString() !== recipientId
      ) {
        return res
          .status(403)
          .json({
            error:
              "Recipient must be either the author or the claimed user of this post",
          });
      }
    }

    // Create message
    const message = new Message({
      sender: req.user.id,
      recipient: recipientId,
      post: postId || null,
      content,
      attachments: req.files ? req.files.map((file) => file.path) : [],
    });

    await message.save();

    // Populate sender info for response
    const messageWithSender = await Message.findById(message._id)
      .populate("sender", "firstName lastName profilePicture")
      .populate("recipient", "firstName lastName profilePicture")
      .populate("post", "title type");

    res.status(201).json(messageWithSender);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get user's messages
// @route   GET /api/messages
// @access  Private
exports.getMessages = async (req, res) => {
  try {
    const { page = 1, limit = 20, userId, postId } = req.query;

    let query = {
      $or: [{ sender: req.user.id }, { recipient: req.user.id }],
    };

    // Filter by specific user if provided
    if (userId) {
      query.$and = [
        query,
        {
          $or: [{ sender: userId }, { recipient: userId }],
        },
      ];
    }

    // Filter by post if provided
    if (postId) {
      query.post = postId;
    }

    // Get total count for pagination
    const total = await Message.countDocuments(query);

    // Get messages with pagination
    const messages = await Message.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate("sender", "firstName lastName profilePicture")
      .populate("recipient", "firstName lastName profilePicture")
      .populate("post", "title type group");

    // Mark messages as read if they were sent by someone else
    await Message.updateMany(
      {
        recipient: req.user.id,
        read: false,
        ...(userId || postId
          ? { $or: [{ sender: userId }, { recipient: userId }] }
          : {}),
      },
      { read: true }
    );

    res.json({
      messages,
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / limit),
      totalMessages: total,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get conversation with a specific user
// @route   GET /api/messages/conversation/:userId
// @access  Private
exports.getConversation = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const messages = await Message.find({
      $or: [
        { sender: req.user.id, recipient: req.params.userId },
        { sender: req.params.userId, recipient: req.user.id },
      ],
    })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate("sender", "firstName lastName profilePicture")
      .populate("recipient", "firstName lastName profilePicture")
      .populate("post", "title type group");

    // Get total count for pagination
    const total = await Message.countDocuments({
      $or: [
        { sender: req.user.id, recipient: req.params.userId },
        { sender: req.params.userId, recipient: req.user.id },
      ],
    });

    // Mark messages as read
    await Message.updateMany(
      { recipient: req.user.id, sender: req.params.userId, read: false },
      { read: true }
    );

    res.json({
      messages,
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / limit),
      totalMessages: total,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Get unread message count
// @route   GET /api/messages/unread
// @access  Private
exports.getUnreadCount = async (req, res) => {
  try {
    const count = await Message.countDocuments({
      recipient: req.user.id,
      read: false,
    });

    res.json({ unreadCount: count });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};

// @desc    Delete a message
// @route   DELETE /api/messages/:id
// @access  Private
exports.deleteMessage = async (req, res) => {
  try {
    const message = await Message.findById(req.params.id);

    if (!message) {
      return res.status(404).json({ error: "Message not found" });
    }

    // Check if user is sender or recipient
    if (
      message.sender.toString() !== req.user.id &&
      message.recipient.toString() !== req.user.id
    ) {
      return res
        .status(403)
        .json({ error: "Not authorized to delete this message" });
    }

    await message.remove();

    res.json({ success: true, message: "Message deleted successfully" });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Server error" });
  }
};
