
import express from "express";

import {
  getDashboardStats,
  getAllBookings,
  getAllUsers,
} from "../controllers/adminController.js";
import { getAllServices } from "../controllers/serviceController.js";

import {
  protect,
  authorizeRole,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRole("admin"));

router.get("/stats", getDashboardStats);
router.get("/bookings", getAllBookings);
router.get("/users", getAllUsers);
router.get("/services", getAllServices);

export default router;
