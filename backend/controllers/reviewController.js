
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import ProviderProfile from "../models/ProviderProfile.js";

// Customer submits a review
export const createReview = async function (req, res) {
  try {
    const { bookingId, rating, comment } = req.body;

    if (
      !bookingId ||
      rating === undefined ||
      typeof comment !== "string" ||
      !comment.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Booking, rating and comment are required",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID",
      });
    }

    if (
      !Number.isInteger(Number(rating)) ||
      Number(rating) < 1 ||
      Number(rating) > 5
    ) {
      return res.status(400).json({
        success: false,
        message: "Rating must be between 1 and 5",
      });
    }

    if (comment.trim().length < 3 || comment.trim().length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Comment must be between 3 and 1000 characters",
      });
    }

    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    if (booking.customer.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only review your own bookings",
      });
    }

    if (booking.status !== "Completed") {
      return res.status(400).json({
        success: false,
        message: "You can only review completed bookings",
      });
    }

    const existingReview = await Review.findOne({ booking: bookingId });

    if (existingReview) {
      return res.status(409).json({
        success: false,
        message: "You have already reviewed this booking",
      });
    }

    const review = await Review.create({
      booking: booking._id,
      customer: req.user._id,
      provider: booking.provider,
      rating: Number(rating),
      comment: comment.trim(),
    });

    // Recalculate provider rating
    const stats = await Review.aggregate([
      {
        $match: {
          provider: booking.provider,
        },
      },
      {
        $group: {
          _id: "$provider",
          averageRating: { $avg: "$rating" },
          totalReviews: { $sum: 1 },
        },
      },
    ]);

    if (stats.length > 0) {
      await ProviderProfile.findOneAndUpdate(
        { user: booking.provider },
        {
          averageRating: Number(stats[0].averageRating.toFixed(1)),
          totalReviews: stats[0].totalReviews,
        }
      );
    }

    return res.status(201).json({
      success: true,
      message: "Review submitted successfully",
      review,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This booking has already been reviewed",
      });
    }

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get reviews for a provider
export const getProviderReviews = async function (req, res) {
  try {
    const { providerId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(providerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid provider ID",
      });
    }

    const profile = await ProviderProfile.findOne({
      user: providerId,
      verificationStatus: "approved",
    })
      .select("user bio categories averageRating totalReviews")
      .populate({
        path: "user",
        match: { role: "provider", isActive: { $ne: false } },
        select: "name",
      });

    if (!profile?.user) {
      return res.status(404).json({
        success: false,
        message: "Approved provider profile not found",
      });
    }

    const reviews = await Review.find({ provider: providerId })
      .populate("customer", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      averageRating: profile.averageRating,
      totalReviews: profile.totalReviews,
      provider: {
        _id: profile.user._id,
        name: profile.user.name,
        bio: profile.bio,
        categories: profile.categories,
      },
      reviews,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getMyReviews = async function (req, res) {
  try {
    const reviews = await Review.find({ customer: req.user._id })
      .populate({
        path: "booking",
        select: "trackingNumber service",
        populate: { path: "service", select: "name category" },
      })
      .populate("provider", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: reviews.length,
      reviews,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
