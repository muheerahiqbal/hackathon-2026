
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

let io;

export const initializeSocket = function (httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: [process.env.CLIENT_URL, "http://localhost:5173"].filter(Boolean),
      credentials: true,
    },
  });

  // Authenticate socket connections
  io.use(async function (socket, next) {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      const user = await User.findById(decoded.id).select("-password");

      if (!user || user.isActive === false) {
        return next(new Error("Invalid or inactive account"));
      }

      socket.user = user;
      next();
    } catch (error) {
      next(new Error("Invalid socket token"));
    }
  });

  io.on("connection", function (socket) {
    const userRoom = socket.user._id.toString();

    socket.join(userRoom);

    console.log(`Socket connected: ${userRoom}`);

    socket.on("disconnect", function () {
      console.log(`Socket disconnected: ${userRoom}`);
    });
  });

  return io;
};

export const getIO = function () {
  if (!io) {
    return null;
  }

  return io;
};
