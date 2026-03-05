const express = require("express");
const mongoose = require("mongoose");
const User = require("../models/User");
const { auth } = require("../middleware/auth");

const router = express.Router();

// --- Location Privacy ---

// GET /api/location/privacy
router.get("/privacy", auth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId)
      .select("locationSharing")
      .populate("locationSharing.selectedUsers", "username displayName avatar")
      .lean();
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ privacy: user.locationSharing });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/location/privacy/mode
router.patch("/privacy/mode", auth, async (req, res, next) => {
  try {
    const { mode } = req.body;
    if (!["everyone", "friends", "selected", "ghost"].includes(mode)) {
      return res.status(400).json({
        error: "mode must be one of: everyone, friends, selected, ghost",
      });
    }
    const user = await User.findByIdAndUpdate(
      req.userId,
      { "locationSharing.mode": mode },
      { new: true }
    )
      .select("locationSharing")
      .populate("locationSharing.selectedUsers", "username displayName avatar")
      .lean();
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ privacy: user.locationSharing });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/location/privacy/selected — add users to selected list (for mode "selected")
router.patch("/privacy/selected", auth, async (req, res, next) => {
  try {
    const { userIds } = req.body;
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ error: "userIds array required" });
    }

    const me = await User.findById(req.userId);
    const friendIds = new Set(me.friends.map((id) => id.toString()));
    const validIds = userIds.filter((id) => friendIds.has(id.toString()));

    await User.findByIdAndUpdate(req.userId, {
      $addToSet: {
        "locationSharing.selectedUsers": { $each: validIds.map((id) => new mongoose.Types.ObjectId(id)) },
      },
    });

    const user = await User.findById(req.userId)
      .select("locationSharing")
      .populate("locationSharing.selectedUsers", "username displayName avatar")
      .lean();
    res.json({ privacy: user.locationSharing });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/location/privacy/selected/:userId
router.delete("/privacy/selected/:userId", auth, async (req, res, next) => {
  try {
    const targetId = req.params.userId;
    await User.findByIdAndUpdate(req.userId, {
      $pull: { "locationSharing.selectedUsers": new mongoose.Types.ObjectId(targetId) },
    });
    const user = await User.findById(req.userId)
      .select("locationSharing")
      .populate("locationSharing.selectedUsers", "username displayName avatar")
      .lean();
    res.json({ privacy: user.locationSharing });
  } catch (err) {
    next(err);
  }
});

// --- Map / Location (non-live metadata) ---

function canSeeLocation(owner, viewerId) {
  const mode = owner.locationSharing?.mode || "friends";
  if (mode === "ghost") return false;
  if (mode === "everyone") return true;
  if (mode === "friends") {
    return owner.friends.some((id) => id.toString() === viewerId);
  }
  if (mode === "selected") {
    const selected = owner.locationSharing?.selectedUsers || [];
    return selected.some((id) => id.toString() === viewerId);
  }
  return false;
}

// GET /api/location/friends — list friends whose location you can see + their last-known location
router.get("/friends", auth, async (req, res, next) => {
  try {
    const me = await User.findById(req.userId)
      .populate("friends", "username displayName avatar locationSharing lastKnownLocation lastSeen")
      .lean();
    const viewerId = req.userId.toString();
    const locations = [];
    for (const friend of me?.friends || []) {
      const friendObj = friend._id ? { ...friend, id: friend._id } : friend;
      const owner = {
        ...friendObj,
        friends: [req.userId],
        locationSharing: friend.locationSharing || { mode: "friends", selectedUsers: [] },
      };
      if (!canSeeLocation(owner, viewerId)) continue;
      locations.push({
        userId: friend._id,
        username: friend.username,
        displayName: friend.displayName,
        avatar: friend.avatar,
        lastKnownLocation: friend.lastKnownLocation,
        lastSeen: friend.lastSeen,
      });
    }
    res.json({ locations });
  } catch (err) {
    next(err);
  }
});

// GET /api/location/:userId/last-known
router.get("/:userId/last-known", auth, async (req, res, next) => {
  try {
    const target = await User.findById(req.params.userId)
      .select("locationSharing friends lastKnownLocation lastSeen username displayName avatar")
      .lean();
    if (!target) return res.status(404).json({ error: "User not found" });

    if (!canSeeLocation(target, req.userId.toString())) {
      return res.status(403).json({ error: "You cannot see this user's location" });
    }

    res.json({
      userId: target._id,
      username: target.username,
      displayName: target.displayName,
      avatar: target.avatar,
      lastKnownLocation: target.lastKnownLocation,
      lastSeen: target.lastSeen,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/location/heartbeat — update current user's last-known location and lastSeen
router.post("/heartbeat", auth, async (req, res, next) => {
  try {
    const { lat, lng } = req.body;
    if (typeof lat !== "number" || typeof lng !== "number") {
      return res.status(400).json({ error: "lat and lng (numbers) required" });
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: "Invalid coordinates" });
    }

    const now = new Date();
    await User.findByIdAndUpdate(req.userId, {
      lastSeen: now,
      "lastKnownLocation.lat": lat,
      "lastKnownLocation.lng": lng,
      "lastKnownLocation.updatedAt": now,
    });

    res.json({
      lastKnownLocation: { lat, lng, updatedAt: now },
      lastSeen: now,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
