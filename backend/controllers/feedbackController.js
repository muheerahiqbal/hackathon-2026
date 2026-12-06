import Feedback from "../models/Feedback.js";
import { notifyAdmins } from "../utils/createNotification.js";

export const createFeedback = async function (req, res) {
  try {
    const { category = "other", message } = req.body || {};
    const validCategories = ["suggestion", "bug", "experience", "other"];

    if (!validCategories.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Choose a valid feedback category",
      });
    }

    if (
      typeof message !== "string" ||
      message.trim().length < 5 ||
      message.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: "Feedback must be between 5 and 2000 characters",
      });
    }

    const feedback = await Feedback.create({
      user: req.user._id,
      category,
      message: message.trim(),
    });

    try {
      await notifyAdmins({
        title: "New customer feedback",
        message: `${req.user.name} submitted ${category} feedback`,
        type: "system",
      });
    } catch (notificationError) {
      console.error(
        "Feedback notification failed:",
        notificationError.message
      );
    }

    return res.status(201).json({
      success: true,
      message: "Feedback submitted",
      feedback,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getAllFeedback = async function (req, res) {
  try {
    const feedback = await Feedback.find()
      .populate("user", "name email role")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: feedback.length,
      feedback,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
