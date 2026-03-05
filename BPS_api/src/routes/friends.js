const express = require("express");
const mongoose = require("mongoose");
const User = require("../models/User");
const { auth } = require("../middleware/auth");

const router = express.Router();

// POST /api/friends/request/:userId
router.post("/request/:userId", auth, async (req, res, next) => {
  try {
    const targetId = req.params.userId;
    if (targetId === req.userId.toString()) {
      return res.status(400).json({ error: "Cannot send request to yourself" });
    }

    const target = await User.findById(targetId);
    if (!target) return res.status(404).json({ error: "User not found" });

    const me = await User.findById(req.userId);
    if (me.friends.some((id) => id.toString() === targetId)) {
      return res.status(400).json({ error: "Already friends" });
    }
    if (me.friendRequests.outgoing.some((id) => id.toString() === targetId)) {
      return res.status(400).json({ error: "Friend request already sent" });
    }
    if (me.friendRequests.incoming.some((id) => id.toString() === targetId)) {
      return res.status(400).json({ error: "Accept their request first" });
    }

    await User.updateOne(
      { _id: req.userId },
      { $addToSet: { "friendRequests.outgoing": targetId } }
    );
    await User.updateOne(
      { _id: targetId },
      { $addToSet: { "friendRequests.incoming": req.userId } }
    );

    res.status(201).json({ message: "Friend request sent" });
  } catch (err) {
    next(err);
  }
});

// POST /api/friends/accept/:userId
router.post("/accept/:userId", auth, async (req, res, next) => {
  try {
    const fromId = req.params.userId;
    const me = await User.findById(req.userId);
    const hasIncoming = me.friendRequests.incoming.some(
      (id) => id.toString() === fromId
    );
    if (!hasIncoming) {
      return res.status(400).json({ error: "No incoming request from this user" });
    }

    await User.updateOne(
      { _id: req.userId },
      {
        $pull: { "friendRequests.incoming": new mongoose.Types.ObjectId(fromId) },
        $addToSet: { friends: fromId },
      }
    );
    await User.updateOne(
      { _id: fromId },
      {
        $pull: { "friendRequests.outgoing": req.userId },
        $addToSet: { friends: req.userId },
      }
    );

    res.json({ message: "Friend request accepted" });
  } catch (err) {
    next(err);
  }
});

// POST /api/friends/reject/:userId
router.post("/reject/:userId", auth, async (req, res, next) => {
  try {
    const fromId = req.params.userId;
    const me = await User.findById(req.userId);
    const hasIncoming = me.friendRequests.incoming.some(
      (id) => id.toString() === fromId
    );
    if (!hasIncoming) {
      return res.status(400).json({ error: "No incoming request from this user" });
    }

    await User.updateOne(
      { _id: req.userId },
      { $pull: { "friendRequests.incoming": new mongoose.Types.ObjectId(fromId) } }
    );
    await User.updateOne(
      { _id: fromId },
      { $pull: { "friendRequests.outgoing": req.userId } }
    );

    res.json({ message: "Friend request rejected" });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/friends/remove/:userId
router.delete("/remove/:userId", auth, async (req, res, next) => {
  try {
    const friendId = req.params.userId;
    const me = await User.findById(req.userId);
    const isFriend = me.friends.some((id) => id.toString() === friendId);
    if (!isFriend) {
      return res.status(400).json({ error: "Not friends with this user" });
    }

    await User.updateOne(
      { _id: req.userId },
      {
        $pull: {
          friends: new mongoose.Types.ObjectId(friendId),
          "locationSharing.selectedUsers": new mongoose.Types.ObjectId(friendId),
        },
      }
    );
    await User.updateOne(
      { _id: friendId },
      {
        $pull: {
          friends: req.userId,
          "locationSharing.selectedUsers": req.userId,
        },
      }
    );

    res.json({ message: "Friend removed" });
  } catch (err) {
    next(err);
  }
});

// GET /api/friends/list
router.get("/list", auth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId)
      .populate("friends", "username displayName avatar lastSeen")
      .lean();
    const friends = (user?.friends || []).map((f) => ({
      ...f,
      lastSeen: f.lastSeen,
    }));
    res.json({ friends });
  } catch (err) {
    next(err);
  }
});

// GET /api/friends/requests/incoming
router.get("/requests/incoming", auth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId)
      .populate("friendRequests.incoming", "username displayName avatar")
      .lean();
    const incoming = user?.friendRequests?.incoming || [];
    res.json({ requests: incoming });
  } catch (err) {
    next(err);
  }
});

// GET /api/friends/requests/outgoing
router.get("/requests/outgoing", auth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId)
      .populate("friendRequests.outgoing", "username displayName avatar")
      .lean();
    const outgoing = user?.friendRequests?.outgoing || [];
    res.json({ requests: outgoing });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
