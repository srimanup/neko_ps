const express = require("express");
const User = require("../models/User");
const { auth } = require("../middleware/auth");

const router = express.Router();

// GET /api/presence/friends — lastSeen (and optionally online indicator) for friends
router.get("/friends", auth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId)
      .populate("friends", "username displayName avatar lastSeen")
      .lean();
    const presence = (user?.friends || []).map((f) => ({
      userId: f._id,
      username: f.username,
      displayName: f.displayName,
      avatar: f.avatar,
      lastSeen: f.lastSeen,
    }));
    res.json({ presence });
  } catch (err) {
    next(err);
  }
});

// GET /api/presence/:userId
router.get("/:userId", auth, async (req, res, next) => {
  try {
    const target = await User.findById(req.params.userId)
      .select("username displayName avatar lastSeen")
      .lean();
    if (!target) return res.status(404).json({ error: "User not found" });

    const me = await User.findById(req.userId).lean();
    const isFriend = me.friends.some(
      (id) => id.toString() === req.params.userId
    );
    if (!isFriend) {
      return res.status(403).json({ error: "Not friends with this user" });
    }

    res.json({
      userId: target._id,
      username: target.username,
      displayName: target.displayName,
      avatar: target.avatar,
      lastSeen: target.lastSeen,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
