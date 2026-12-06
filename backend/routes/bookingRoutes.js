
import express from "express";
import {
  createBooking,
  getMyBookings,
  getBookingById,
  updateBookingStatus,
} from "../controllers/bookingController.js";

import { protect, authorizeRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.post(
  "/",
  authorizeRole("customer"),
  createBooking
);

router.get("/", getMyBookings);

router.get("/:id", getBookingById);

router.patch("/:id/status", updateBookingStatus);

export default router;
