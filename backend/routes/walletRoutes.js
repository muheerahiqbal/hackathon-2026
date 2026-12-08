
import express from "express";

import {
  addDemoWalletCredits,
  getMyWallet,
  payForBooking,
  getMyTransactions,
} from "../controllers/walletController.js";

import {
  protect,
  authorizeRole,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRole("customer"));

router.get("/", getMyWallet);
router.get("/transactions", getMyTransactions);
router.post("/demo/fund", addDemoWalletCredits);
router.post("/pay/:bookingId", payForBooking);

export default router;
