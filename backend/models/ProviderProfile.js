
import mongoose from "mongoose";

const applicationReviewSchema = new mongoose.Schema({
  decision: {
    type: String,
    enum: ["approved", "rejected"],
    required: true,
  },
  rejectionReason: {
    type: String,
    default: "",
    trim: true,
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  reviewedAt: {
    type: Date,
    default: Date.now,
  },
});

const providerProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    bio: {
      type: String,
      default: "",
      trim: true,
    },
    categories: [{
      type: String,
      required: true,
    }],
    serviceAreas: [{
      type: String,
      required: true,
    }],
    documents: [{
      url: { type: String, required: true },
      publicId: { type: String, default: "" },
      documentType: { type: String, required: true },
    }],
    verificationStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    rejectionReason: {
      type: String,
      default: "",
    },
    reviewHistory: {
      type: [applicationReviewSchema],
      default: [],
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    totalReviews: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

export default mongoose.model("ProviderProfile", providerProfileSchema);
