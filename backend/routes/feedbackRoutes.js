import express from "express";
import {
  createFeedback,
  getAllFeedback,
} from "../controllers/feedbackController.js";
import { authorizeRole, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);
router.post("/", authorizeRole("customer", "provider", "admin"), createFeedback);
router.get("/admin", authorizeRole("admin"), getAllFeedback);

export default router;
