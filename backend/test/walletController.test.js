import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Transaction from "../models/Transaction.js";
import { payForBooking } from "../controllers/walletController.js";

test("payment idempotency lookup does not expose another customer's transaction", async function () {
  const originalStartSession = mongoose.startSession;
  const originalTransactionFindOne = Transaction.findOne;
  const originalBookingFindOne = Booking.findOne;
  const requesterId = new mongoose.Types.ObjectId().toString();
  const bookingOwnerId = new mongoose.Types.ObjectId().toString();
  const bookingId = new mongoose.Types.ObjectId().toString();
  const session = {
    withTransaction: async function (callback) {
      await callback();
    },
    endSession: async function () {},
  };
  let transactionQuery;

  mongoose.startSession = async function () {
    return session;
  };
  Transaction.findOne = function (query) {
    transactionQuery = query;
    return {
      session: async function () {
        return query.user === bookingOwnerId
          ? {
              user: bookingOwnerId,
              booking: bookingId,
              status: "success",
            }
          : null;
      },
    };
  };
  Booking.findOne = function (query) {
    assert.equal(query.customer, requesterId);
    return {
      session: async function () {
        return null;
      },
    };
  };

  const response = {
    statusCode: null,
    body: null,
    status: function (statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json: function (body) {
      this.body = body;
      return this;
    },
  };

  try {
    await payForBooking(
      {
        params: { bookingId },
        user: { _id: requesterId },
      },
      response
    );

    assert.equal(transactionQuery.user, requesterId);
    assert.equal(response.statusCode, 404);
    assert.equal(response.body.message, "Booking not found");
  } finally {
    mongoose.startSession = originalStartSession;
    Transaction.findOne = originalTransactionFindOne;
    Booking.findOne = originalBookingFindOne;
  }
});
