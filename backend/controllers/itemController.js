import Item from "../models/Item.js";
import User from "../models/User.js";
import cloudinary from "../config/cloudinary.js";
import { sendEmail } from "../utils/sendEmail.js";

const uploadToCloudinary = (fileBuffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ folder: "hackathon_uploads" }, (err, result) => {
      if (err) reject(err);
      else resolve(result.secure_url);
    });
    stream.end(fileBuffer);
  });

export const createItem = async (req, res) => {
  try {
    const { title, description, category, dateSlot, providerEmail } = req.body;
    if (!title || !description) {
      return res.status(400).json({ success: false, message: "Title and description are required" });
    }

    let imageUrl = "";
    if (req.file) {
      imageUrl = await uploadToCloudinary(req.file.buffer);
    }

    const item = await Item.create({
      title,
      description,
      category,
      dateSlot,
      providerEmail,
      imageUrl,
      createdBy: req.user._id,
    });

    sendEmail({
      to: req.user.email,
      subject: `Request Submitted: ${title}`,
      html: `<p>Hi ${req.user.name}, your request <b>${title}</b> has been submitted (Status: Pending).</p>`,
    });

    if (providerEmail) {
      sendEmail({
        to: providerEmail,
        subject: `New Schedule/Request Assigned: ${title}`,
        html: `<p>Hello, a new request/appointment (<b>${title}</b>) has been scheduled by ${req.user.name} (${req.user.email}).</p>`,
      });
    }

    res.status(201).json({ success: true, item });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getItems = async (req, res) => {
  try {
    const { search, status } = req.query;
    let query = req.user.role === "admin" ? {} : { createdBy: req.user._id };

    if (status && status !== "all") query.status = status;
    if (search) query.title = { $regex: search, $options: "i" };

    const items = await Item.find(query).populate("createdBy", "name email").sort({ createdAt: -1 });
    res.status(200).json({ success: true, items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateItemStatusOrDetails = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id).populate("createdBy", "name email");
    if (!item) return res.status(404).json({ success: false, message: "Item not found" });

    if (req.user.role !== "admin" && item.createdBy._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Not authorized to update this item" });
    }

    const prevStatus = item.status;
    Object.assign(item, req.body);
    await item.save();

    if (req.body.status && req.body.status !== prevStatus) {
      sendEmail({
        to: item.createdBy.email,
        subject: `Status Updated: ${item.title} is now ${item.status.toUpperCase()}`,
        html: `<p>Hi ${item.createdBy.name}, your request <b>${item.title}</b> status is now <b>${item.status}</b>. ${item.adminNote ? `Note: ${item.adminNote}` : ""}</p>`,
      });

      if (item.providerEmail) {
        sendEmail({
          to: item.providerEmail,
          subject: `Schedule ${item.status.toUpperCase()}: ${item.title}`,
          html: `<p>The scheduled request <b>${item.title}</b> has been marked as <b>${item.status}</b>.</p>`,
        });
      }
    }

    res.status(200).json({ success: true, item });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteItem = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Item not found" });

    if (req.user.role !== "admin" && item.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    await item.deleteOne();
    res.status(200).json({ success: true, message: "Deleted successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAdminStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalItems = await Item.countDocuments();
    const pendingItems = await Item.countDocuments({ status: "pending" });
    const approvedItems = await Item.countDocuments({ status: "approved" });
    res.status(200).json({ success: true, stats: { totalUsers, totalItems, pendingItems, approvedItems } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
