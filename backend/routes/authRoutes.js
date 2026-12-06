
import express from "express";

import {
  registerUser,
  loginUser,
  loginAdmin,
  registerAdmin,
  getMe,
  logoutUser,
} from "../controllers/authController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// Customer and provider
router.post("/register", registerUser);
router.post("/login", loginUser);

// Admin
router.post("/admin/register", registerAdmin);
router.post("/admin/login", loginAdmin);

// Authenticated user
router.get("/me", protect, getMe);
router.post("/logout", protect, logoutUser);

export default router;
