
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import { getIO } from "../sockets/socket.js";

export const createNotification = async function ({
  recipient,
  title,
  message,
  type = "system",
  booking = null,
}) {
  const notification = await Notification.create({
    recipient,
    title,
    message,
    type,
    booking,
  });

  const io = getIO();

  if (io) {
    io.to(recipient.toString()).emit("notification:new", notification);
  }

  return notification;
};

export const notifyAdmins = async function (notification) {
  const admins = await User.find({
    role: "admin",
    isActive: { $ne: false },
  }).select("_id");

  return Promise.all(
    admins.map(function (admin) {
      return createNotification({
        ...notification,
        recipient: admin._id,
      });
    })
  );
};
