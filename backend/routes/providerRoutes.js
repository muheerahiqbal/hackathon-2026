
import express from "express";

import {
  applyAsProvider,
  getAvailableProvidersForService,
  getMyProviderProfile,
  getProviderApplications,
  reviewProviderApplication,
} from "../controllers/providerController.js";

import { protect, authorizeRole } from "../middleware/authMiddleware.js";
import { upload } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.use(protect);

router.get(
  "/available",
  authorizeRole("customer"),
  getAvailableProvidersForService
);

router.post(
  "/apply",
  authorizeRole("provider"),
  upload.array("documents", 5),
  applyAsProvider
);

router.get(
  "/me",
  authorizeRole("provider"),
  getMyProviderProfile
);

router.get(
  "/applications",
  authorizeRole("admin"),
  getProviderApplications
);

router.patch(
  "/applications/:id/review",
  authorizeRole("admin"),
  reviewProviderApplication
);

export default router;
