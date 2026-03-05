// realtime/auth.js
const jwt = require("jsonwebtoken");

function socketAuth(io) {
  io.use((socket, next) => {
    try {
      let token = socket.handshake.auth?.token;

      if (!token) {
        console.log("Socket rejected: no token");
        return next(new Error("Unauthorized"));
      }

      // remove Bearer prefix if sent accidentally
      if (token.startsWith("Bearer ")) {
        token = token.slice(7);
      }

      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

      const userId = decoded.id || decoded._id || decoded.userId;

      if (!userId) {
        console.log("Socket rejected: invalid payload", decoded);
        return next(new Error("Unauthorized"));
      }

      socket.userId = userId;
      next();

    } catch (err) {
      console.log("Socket JWT error:", err.message);
      next(new Error("Unauthorized"));
    }
  });
}

module.exports = socketAuth;
