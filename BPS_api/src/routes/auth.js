const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const Session = require("../models/Session");
const config = require("../config");
const { auth } = require("../middleware/auth");

const router = express.Router();

function generateTokens(userId) {
  const accessToken = jwt.sign(
    { userId: userId.toString() },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiry }
  );
  const refreshToken = jwt.sign(
    { userId: userId.toString(), rnd: crypto.randomBytes(16).toString("hex") },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiry }
  );
  return { accessToken, refreshToken };
}

function getRefreshExpiry() {
  const match = config.jwt.refreshExpiry.match(/^(\d+)([dm])$/);
  if (!match) return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const [, num, unit] = match;
  const n = parseInt(num, 10);
  if (unit === "d") return new Date(Date.now() + n * 24 * 60 * 60 * 1000);
  return new Date(Date.now() + n * 60 * 1000);
}

// POST /api/auth/register
router.post("/register", async (req, res, next) => {
  try {
    const { username, email, password, displayName } = req.body;
    if (!username || !email || !password) {
      return res
        .status(400)
        .json({ error: "Username, email and password are required" });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters" });
    }

    const existing = await User.findOne({
      $or: [{ username: username.toLowerCase() }, { email: email.toLowerCase() }],
    });
    if (existing) {
      return res
        .status(409)
        .json({ error: "Username or email already in use" });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      username: username.trim().toLowerCase(),
      email: email.trim().toLowerCase(),
      passwordHash,
      displayName: displayName?.trim() || "",
    });

    const { accessToken, refreshToken } = generateTokens(user._id);
    const expiresAt = getRefreshExpiry();
    await Session.create({
      user: user._id,
      refreshToken,
      userAgent: req.get("user-agent"),
      ip: req.ip,
      expiresAt,
    });

    const u = user.toJSON();
    res.status(201).json({
      user: u,
      accessToken,
      refreshToken,
      expiresIn: config.jwt.accessExpiry,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    await User.updateOne(
      { _id: user._id },
      { lastSeen: new Date() }
    );

    const { accessToken, refreshToken } = generateTokens(user._id);
    const expiresAt = getRefreshExpiry();
    await Session.create({
      user: user._id,
      refreshToken,
      userAgent: req.get("user-agent"),
      ip: req.ip,
      expiresAt,
    });

    const u = user.toJSON();
    res.json({
      user: u,
      accessToken,
      refreshToken,
      expiresIn: config.jwt.accessExpiry,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/refresh
router.post("/refresh", async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ error: "Refresh token required" });
    }

    const decoded = jwt.verify(refreshToken, config.jwt.refreshSecret);
    const session = await Session.findOne({
      refreshToken,
      user: decoded.userId,
      expiresAt: { $gt: new Date() },
    });
    if (!session) {
      return res.status(401).json({ error: "Invalid or expired refresh token" });
    }

    const accessToken = jwt.sign(
      { userId: decoded.userId },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiry }
    );

    res.json({
      accessToken,
      expiresIn: config.jwt.accessExpiry,
    });
  } catch (err) {
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Invalid or expired refresh token" });
    }
    next(err);
  }
});

// POST /api/auth/logout — send refreshToken in body to invalidate this session
router.post("/logout", auth, async (req, res, next) => {
  try {
    const refreshToken = req.body.refreshToken;
    if (refreshToken) {
      await Session.deleteOne({
        user: req.userId,
        refreshToken,
      });
    }
    res.json({ message: "Logged out" });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout-all
router.post("/logout-all", auth, async (req, res, next) => {
  try {
    await Session.deleteMany({ user: req.userId });
    res.json({ message: "Logged out from all devices" });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get("/me", auth, (req, res) => {
  res.json({ user: req.user.toJSON() });
});

module.exports = router;
