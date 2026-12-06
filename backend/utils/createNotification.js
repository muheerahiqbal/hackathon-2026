
import Notification from "../models/Notification.js";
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
