
import mongoose from "mongoose";
import Wallet from "../models/Wallet.js";
import Booking from "../models/Booking.js";
import Transaction from "../models/Transaction.js";
import {
  createNotification,
  notifyAdmins,
} from "../utils/createNotification.js";

const demoCreditAmounts = [1000, 3000, 5000];

const isDemoWalletFundingEnabled = function () {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.ENABLE_DEMO_WALLET_FUNDING !== "true" ||
    !process.env.MONGODB_URI
  ) {
    return false;
  }

  try {
    const uri = new URL(process.env.MONGODB_URI);
    const databaseName = decodeURIComponent(uri.pathname.split("/").filter(Boolean)[0] || "");
    const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

    return (
      localHosts.has(uri.hostname.toLowerCase()) &&
      /(?:^|[-_])(demo|test|local)(?:$|[-_])/i.test(databaseName)
    );
  } catch {
    return false;
  }
};

// Get customer's wallet
export const getMyWallet = async function (req, res) {
  try {
    const wallet = await Wallet.findOne({ user: req.user._id });

    return res.status(200).json({
      success: true,
      wallet: wallet || {
        user: req.user._id,
        balance: 0,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Add local-only demo credits to a customer's wallet.
export const addDemoWalletCredits = async function (req, res) {
  if (!isDemoWalletFundingEnabled()) {
    return res.status(403).json({
      success: false,
      message: "Demo wallet funding is only available in an explicitly enabled local demo database",
    });
  }

  const amount = Number(req.body?.amount);
  if (!Number.isInteger(amount) || !demoCreditAmounts.includes(amount)) {
    return res.status(400).json({
      success: false,
      message: "Choose a demo credit amount of Rs. 1,000, Rs. 3,000, or Rs. 5,000",
    });
  }

  const requestKey =
    req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"];
  if (typeof requestKey !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(requestKey)) {
    return res.status(400).json({
      success: false,
      message: "A valid Idempotency-Key header is required",
    });
  }

  const userId = req.user._id;
  const idempotencyKey = `demo-topup-${userId}-${requestKey}`;
  let session;
  let result;

  try {
    session = await mongoose.startSession();
    await session.withTransaction(async function () {
      const existingTransaction = await Transaction.findOne({
        idempotencyKey,
        user: userId,
      }).session(session);

      if (existingTransaction) {
        if (
          existingTransaction.type !== "topup" ||
          existingTransaction.amount !== amount
        ) {
          throw new Error("DEMO_IDEMPOTENCY_CONFLICT");
        }

        const wallet = await Wallet.findOne({ user: userId }).session(session);
        result = {
          alreadyApplied: true,
          transaction: existingTransaction,
          wallet,
        };
        return;
      }

      const wallet = await Wallet.findOneAndUpdate(
        { user: userId },
        { $inc: { balance: amount } },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true,
          session,
        }
      );
      const [transaction] = await Transaction.create(
        [
          {
            user: userId,
            booking: null,
            type: "topup",
            amount,
            idempotencyKey,
            status: "success",
            description: `DEMO WALLET CREDIT - NOT REAL MONEY (Rs. ${amount.toLocaleString("en-US")})`,
          },
        ],
        { session }
      );

      result = { alreadyApplied: false, transaction, wallet };
    });

    if (!result?.wallet) {
      return res.status(500).json({
        success: false,
        message: "Demo wallet credit could not be confirmed",
      });
    }

    return res.status(200).json({
      success: true,
      message: result.alreadyApplied
        ? "This demo credit was already applied"
        : "Demo credits added",
      wallet: result.wallet,
      transaction: result.transaction,
      alreadyApplied: result.alreadyApplied,
    });
  } catch (error) {
    if (error.message === "DEMO_IDEMPOTENCY_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "This Idempotency-Key was already used for a different demo credit",
      });
    }

    if (error.code === 11000) {
      const existingTransaction = await Transaction.findOne({
        idempotencyKey,
        user: userId,
      });
      if (existingTransaction?.type === "topup") {
        if (existingTransaction.amount !== amount) {
          return res.status(409).json({
            success: false,
            message: "This Idempotency-Key was already used for a different demo credit",
          });
        }

        const wallet = await Wallet.findOne({ user: userId });
        if (wallet) {
          return res.status(200).json({
            success: true,
            message: "This demo credit was already applied",
            wallet,
            transaction: existingTransaction,
            alreadyApplied: true,
          });
        }
      }
    }

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  } finally {
    if (session) await session.endSession();
  }
};

// Pay for a booking using wallet balance
export const payForBooking = async function (req, res) {
  const session = await mongoose.startSession();
  let result;

  const { bookingId } = req.params;
  const userId = req.user._id;

  try {
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID",
      });
    }

    const idempotencyKey = `booking-payment-${bookingId}`;

    await session.withTransaction(async function () {
      const existingTransaction = await Transaction.findOne({
        idempotencyKey,
        user: userId,
      }).session(session);

      if (existingTransaction) {
        result = {
          alreadyPaid: true,
          transaction: existingTransaction,
        };
        return;
      }

      const booking = await Booking.findOne({
        _id: bookingId,
        customer: userId,
      }).session(session);

      if (!booking) {
        throw new Error("BOOKING_NOT_FOUND");
      }

      if (booking.paymentStatus === "Paid") {
        throw new Error("BOOKING_ALREADY_PAID");
      }

      if (["Completed", "Cancelled"].includes(booking.status)) {
        throw new Error("BOOKING_NOT_PAYABLE");
      }

      const wallet = await Wallet.findOneAndUpdate(
        {
          user: userId,
          balance: { $gte: booking.amount },
        },
        {
          $inc: { balance: -booking.amount },
        },
        {
          new: true,
          session,
        }
      );

      if (!wallet) {
        throw new Error("INSUFFICIENT_BALANCE");
      }

      const receiptNumber = `SHR-${booking.trackingNumber}`;

      const [transaction] = await Transaction.create(
        [
          {
            user: userId,
            booking: booking._id,
            type: "payment",
            amount: booking.amount,
            idempotencyKey,
            receiptNumber,
            status: "success",
            description: `Payment for ${booking.trackingNumber}`,
          },
        ],
        { session }
      );

      booking.paymentStatus = "Paid";
      await booking.save({ session });

      result = {
        alreadyPaid: false,
        transaction,
        remainingBalance: wallet.balance,
        booking,
      };
    });

    if (result.alreadyPaid) {
      return res.status(200).json({
        success: true,
        message: "This booking has already been paid",
        transaction: result.transaction,
      });
    }

    const paymentNotifications = [
      createNotification({
        recipient: userId,
        title: "Payment successful",
        message: `Payment for ${result.booking.trackingNumber} was successful`,
        type: "payment",
        booking: result.booking._id,
      }),
      createNotification({
        recipient: result.booking.provider,
        title: "Booking payment received",
        message: `Payment was received for ${result.booking.trackingNumber}`,
        type: "payment",
        booking: result.booking._id,
      }),
      notifyAdmins({
        title: "Booking payment received",
        message: `Payment was received for ${result.booking.trackingNumber}`,
        type: "payment",
        booking: result.booking._id,
      }),
    ];

    await Promise.all(
      paymentNotifications.map(async function (notification) {
        try {
          await notification;
        } catch (notificationError) {
          console.error(
            "Payment notification failed:",
            notificationError.message
          );
        }
      })
    );

    return res.status(200).json({
      success: true,
      message: "Payment successful",
      transaction: result.transaction,
      remainingBalance: result.remainingBalance,
    });
  } catch (error) {
    if (error.message === "BOOKING_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    if (
      error.message === "BOOKING_ALREADY_PAID" ||
      error.code === 11000
    ) {
      const existing = await Transaction.findOne({
        booking: bookingId,
        user: userId,
        type: "payment",
        status: "success",
      });

      if (existing) {
        return res.status(200).json({
          success: true,
          message: "This booking has already been paid",
          transaction: existing,
        });
      }
    }

    if (error.message === "BOOKING_NOT_PAYABLE") {
      return res.status(400).json({
        success: false,
        message: "This booking cannot be paid",
      });
    }

    if (error.message === "INSUFFICIENT_BALANCE") {
      return res.status(400).json({
        success: false,
        message: "Insufficient wallet balance",
      });
    }

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  } finally {
    await session.endSession();
  }
};

// Get customer's payment history
export const getMyTransactions = async function (req, res) {
  try {
    const transactions = await Transaction.find({
      user: req.user._id,
    })
      .populate("booking", "trackingNumber status amount")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: transactions.length,
      transactions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
