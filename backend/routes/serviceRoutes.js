
import express from "express";

import {
  getServices,
  getServiceById,
  getAllServices,
  createService,
  updateService,
  deactivateService,
} from "../controllers/serviceController.js";

import {
  protect,
  authorizeRole,
} from "../middleware/authMiddleware.js";
import { upload } from "../middleware/uploadMiddleware.js";

const router = express.Router();

// Public catalogue
router.get("/", getServices);
router.get("/admin", protect, authorizeRole("admin"), getAllServices);
router.get("/:id", getServiceById);

// Admin management
router.post("/", protect, authorizeRole("admin", "provider"), upload.single("image"), createService);
router.patch("/:id", protect, authorizeRole("admin"), updateService);
router.delete("/:id", protect, authorizeRole("admin"), deactivateService);

export default router;
