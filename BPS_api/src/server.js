const mongoose = require("mongoose");
const config = require("./config");
const app = require("./app");
const https = require("https");
const fs = require("fs");

const { Server } = require("socket.io");
const socketAuth = require("./realtime/auth");
const state = require("./realtime/state");
const User = require("./models/User");


mongoose
  .connect(config.mongodbUri)
  .then(() => {
    console.log("MongoDB connected");
      
    const server = https.createServer(
      {
        key: fs.readFileSync("./certs/localhost+1-key.pem"),
        cert: fs.readFileSync("./certs/localhost+1.pem"),
      },
      app
    );

    const io = new Server(server, {
      cors: {
        origin: "http://localhost:5173", // React dev server (change if different)
        methods: ["GET", "POST"],
        credentials: true
      }
    });
    socketAuth(io);

    io.on("connection", (socket) => {
      const userId = socket.userId;
      console.log("User connected:", userId);

      // mark online
      state.setOnline(userId, socket.id);

      // join personal private room
      socket.join(userId);

      socket.on("map:join", async () => {
        try {
          const userId = socket.userId;
      
          const user = await User.findById(userId).select("friends");
      
          if (!user) return;
      
          const visibleFriends = [];
      
          for (const friendId of user.friends) {
            const id = friendId.toString();
      
            if (state.isOnline(id)) {
              const loc = state.getLocation(id);
              if (loc) {
                visibleFriends.push({
                  userId: id,
                  ...loc
                });
              }
            }
          }
      
          socket.emit("friends:locations", visibleFriends);
      
        } catch (err) {
          console.error("map:join error", err);
        }
      });

      socket.on("location:update", async (data) => {
        try {
          const userId = socket.userId.toString();
      
          const location = {
            lat: data.lat,
            lng: data.lng,
            accuracy: data.accuracy,
            timestamp: Date.now()
          };
      
          state.setLocation(userId, location);
      
          const user = await User.findById(userId).select("friends");
          if (!user) return;
      
          for (const friendId of user.friends) {
            const fid = friendId.toString(); // VERY IMPORTANT
      
            if (state.isOnline(fid)) {
              console.log(`Sending ${userId} location to ${fid}`);
      
              io.to(fid).emit("friend:moved", {
                userId,
                ...location
              });
            }
          }
      
        } catch (err) {
          console.error("location:update error", err);
        }
      });
      
      
      

      socket.on("disconnect", async () => {
        const userId = socket.userId.toString();
      
        console.log("User disconnected:", userId);
      
        state.setOffline(userId);
      
        // find their friends
        const user = await User.findById(userId).select("friends");
        if (!user) return;
      
        for (const friendId of user.friends) {
          const fid = friendId.toString();
      
          if (state.isOnline(fid)) {
            io.to(fid).emit("friend:offline", { userId });
          }
        }
      });
      
    });

    
    
    server.listen(config.port, "0.0.0.0", () => {
      console.log(`Server listening on port ${config.port}`);
    });
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });
