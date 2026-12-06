import express from "express";
import { createItem, getItems, updateItemStatusOrDetails, deleteItem, getAdminStats } from "../controllers/itemController.js";
import { protect, adminOnly } from "../middleware/authMiddleware.js";
import { upload } from "../middleware/uploadMiddleware.js";

const router = express.Router();
router.get("/admin/stats", protect, adminOnly, getAdminStats);
router.route("/").get(protect, getItems).post(protect, upload.single("image"), createItem);
router.route("/:id").patch(protect, updateItemStatusOrDetails).delete(protect, deleteItem);

export default router;
