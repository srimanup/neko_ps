// realtime/state.js

// userId -> socketId
const onlineUsers = new Map();

// userId -> { lat, lng, accuracy, timestamp }
const liveLocations = new Map();

function setOnline(userId, socketId) {
  onlineUsers.set(userId, socketId);
}

function setOffline(userId) {
  onlineUsers.delete(userId);
  liveLocations.delete(userId);
}

function isOnline(userId) {
  return onlineUsers.has(userId);
}

function getSocketId(userId) {
  return onlineUsers.get(userId);
}

function setLocation(userId, location) {
  liveLocations.set(userId, location);
}

function getLocation(userId) {
  return liveLocations.get(userId);
}

function getAllLocations() {
  return liveLocations;
}

module.exports = {
  onlineUsers,
  liveLocations,
  setOnline,
  setOffline,
  isOnline,
  getSocketId,
  setLocation,
  getLocation,
  getAllLocations
};
