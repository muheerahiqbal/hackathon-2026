
import express from "express";
import {
  createReview,
  getProviderReviews,
  getMyReviews,
} from "../controllers/reviewController.js";

import { protect, authorizeRole } from "../middleware/authMiddleware.js";

const router = express.Router();

// Public: view provider reviews
router.get("/provider/:providerId", getProviderReviews);

// Protected: only customers can submit reviews
router.get("/mine", protect, authorizeRole("customer"), getMyReviews);
router.post(
  "/",
  protect,
  authorizeRole("customer"),
  createReview
);

export default router;
