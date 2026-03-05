const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { auth } = require("../middleware/auth");

const router = express.Router();

// GET /api/users/search?q=
router.get("/search", auth, async (req, res, next) => {
  try {
    const q = (req.query.q || "").trim();
    if (q.length < 2) {
      return res.status(400).json({ error: "Search query must be at least 2 characters" });
    }

    const users = await User.find({
      _id: { $ne: req.userId },
      $or: [
        { username: new RegExp(q, "i") },
        { displayName: new RegExp(q, "i") },
        { email: new RegExp(q, "i") },
      ],
    })
      .select("username displayName avatar")
      .limit(20)
      .lean();

    res.json({ users });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/:userId
router.get("/:userId", auth, async (req, res, next) => {
  try {
    const user = await User.findById(req.params.userId)
      .select("username displayName avatar createdAt")
      .lean();
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    const isFriend = req.user.friends.some(
      (id) => id.toString() === req.params.userId
    );
    res.json({ user: { ...user, isFriend } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/users/:userId — only self
router.patch("/:userId", auth, async (req, res, next) => {
  try {
    if (req.params.userId !== req.userId.toString()) {
      return res.status(403).json({ error: "Can only update your own profile" });
    }

    const allowed = ["displayName", "avatar"];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = typeof req.body[key] === "string" ? req.body[key].trim() : req.body[key];
      }
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: updates },
      { new: true, runValidators: true }
    ).select("-passwordHash -__v");

    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ user: user.toJSON() });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/users/:userId — only self (account deletion)
router.delete("/:userId", auth, async (req, res, next) => {
  try {
    if (req.params.userId !== req.userId.toString()) {
      return res.status(403).json({ error: "Can only delete your own account" });
    }

    const user = await User.findByIdAndDelete(req.userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const Session = require("../models/Session");
    await Session.deleteMany({ user: req.userId });

    res.json({ message: "Account deleted" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
