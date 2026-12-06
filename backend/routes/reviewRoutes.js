
import express from "express";
import {
  createReview,
  getProviderReviews,
} from "../controllers/reviewController.js";

import { protect, authorizeRole } from "../middleware/authMiddleware.js";

const router = express.Router();

// Public: view provider reviews
router.get("/provider/:providerId", getProviderReviews);

// Protected: only customers can submit reviews
router.post(
  "/",
  protect,
  authorizeRole("customer"),
  createReview
);

export default router;
