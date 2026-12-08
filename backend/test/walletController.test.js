import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Wallet from "../models/Wallet.js";
import Transaction from "../models/Transaction.js";
import {
  addDemoWalletCredits,
  payForBooking,
} from "../controllers/walletController.js";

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

test("booking payment rejects an insufficient wallet balance without creating a transaction", async function () {
  const originals = {
    startSession: mongoose.startSession,
    transactionFindOne: Transaction.findOne,
    transactionCreate: Transaction.create,
    bookingFindOne: Booking.findOne,
    walletFindOneAndUpdate: Wallet.findOneAndUpdate,
  };
  const bookingId = new mongoose.Types.ObjectId().toString();
  const customerId = new mongoose.Types.ObjectId().toString();
  const booking = {
    _id: bookingId,
    customer: customerId,
    provider: new mongoose.Types.ObjectId().toString(),
    amount: 2500,
    trackingNumber: "SH-TEST-001",
    status: "Requested",
    paymentStatus: "Unpaid",
    save: async function () {
      assert.fail("An unpaid booking should not be saved after a failed payment");
    },
  };
  const session = {
    withTransaction: async function (callback) {
      await callback();
    },
    endSession: async function () {},
  };
  let walletQuery;
  let walletUpdate;

  mongoose.startSession = async function () {
    return session;
  };
  Transaction.findOne = function () {
    return {
      session: async function () {
        return null;
      },
    };
  };
  Transaction.create = async function () {
    assert.fail("An insufficient payment must not create a transaction");
  };
  Booking.findOne = function (query) {
    assert.equal(query.customer, customerId);
    return {
      session: async function () {
        return booking;
      },
    };
  };
  Wallet.findOneAndUpdate = async function (query, update) {
    walletQuery = query;
    walletUpdate = update;
    return null;
  };

  try {
    const response = createResponse();
    await payForBooking(
      { params: { bookingId }, user: { _id: customerId } },
      response
    );

    assert.equal(response.statusCode, 400);
    assert.equal(response.body.message, "Insufficient wallet balance");
    assert.deepEqual(walletQuery, {
      user: customerId,
      balance: { $gte: booking.amount },
    });
    assert.deepEqual(walletUpdate, { $inc: { balance: -booking.amount } });
    assert.equal(booking.paymentStatus, "Unpaid");
  } finally {
    mongoose.startSession = originals.startSession;
    Transaction.findOne = originals.transactionFindOne;
    Transaction.create = originals.transactionCreate;
    Booking.findOne = originals.bookingFindOne;
    Wallet.findOneAndUpdate = originals.walletFindOneAndUpdate;
  }
});

test("demo wallet funding fails closed for remote databases", async function () {
  const originalEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    enabled: process.env.ENABLE_DEMO_WALLET_FUNDING,
    uri: process.env.MONGODB_URI,
  };
  const originalStartSession = mongoose.startSession;
  let sessionStarted = false;
  mongoose.startSession = async function () {
    sessionStarted = true;
    throw new Error("A database session must not start for a remote database");
  };
  try {
    for (const target of [
      {
        nodeEnv: "development",
        uri: "mongodb+srv://example.invalid/sahulat_demo_test",
      },
      {
        nodeEnv: "production",
        uri: "mongodb://127.0.0.1:27017/sahulat_demo_test",
      },
    ]) {
      process.env.NODE_ENV = target.nodeEnv;
      process.env.ENABLE_DEMO_WALLET_FUNDING = "true";
      process.env.MONGODB_URI = target.uri;
      const response = createResponse();
      await addDemoWalletCredits(
        { body: { amount: 1000 }, headers: { "idempotency-key": "request-1" }, user: { _id: "customer-1" } },
        response
      );

      assert.equal(response.statusCode, 403);
      assert.match(response.body.message, /local demo database/i);
    }

    assert.equal(sessionStarted, false);
  } finally {
    mongoose.startSession = originalStartSession;
    restoreEnvironment(originalEnvironment);
  }
});

test("demo wallet credits are fixed, transactional, and idempotent", async function () {
  const originalEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    enabled: process.env.ENABLE_DEMO_WALLET_FUNDING,
    uri: process.env.MONGODB_URI,
  };
  const originalStartSession = mongoose.startSession;
  const originalWalletFindOne = Wallet.findOne;
  const originalWalletFindOneAndUpdate = Wallet.findOneAndUpdate;
  const originalTransactionFindOne = Transaction.findOne;
  const originalTransactionCreate = Transaction.create;
  const userId = new mongoose.Types.ObjectId().toString();
  let balance = 0;
  let storedTransaction = null;
  let transactionWrites = 0;
  const session = {
    withTransaction: async function (callback) {
      await callback();
    },
    endSession: async function () {},
  };

  process.env.NODE_ENV = "development";
  process.env.ENABLE_DEMO_WALLET_FUNDING = "true";
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/sahulat_demo_test";
  mongoose.startSession = async function () {
    return session;
  };
  Transaction.findOne = function (query) {
    return {
      session: async function () {
        return storedTransaction?.idempotencyKey === query.idempotencyKey
          ? storedTransaction
          : null;
      },
    };
  };
  Wallet.findOne = function () {
    return {
      session: async function () {
        return { user: userId, balance };
      },
    };
  };
  Wallet.findOneAndUpdate = async function (query, update, options) {
    assert.equal(query.user, userId);
    assert.equal(options.upsert, true);
    balance += update.$inc.balance;
    return { user: userId, balance };
  };
  Transaction.create = async function (documents) {
    transactionWrites += 1;
    storedTransaction = { ...documents[0], _id: `transaction-${transactionWrites}` };
    return [storedTransaction];
  };

  try {
    const request = {
      body: { amount: 3000 },
      headers: { "idempotency-key": "request-1" },
      user: { _id: userId },
    };
    const firstResponse = createResponse();
    await addDemoWalletCredits(request, firstResponse);
    assert.equal(firstResponse.statusCode, 200);
    assert.equal(firstResponse.body.wallet.balance, 3000);
    assert.equal(firstResponse.body.transaction.booking, null);
    assert.equal(firstResponse.body.transaction.type, "topup");
    assert.match(firstResponse.body.transaction.description, /NOT REAL MONEY/);
    assert.equal(firstResponse.body.alreadyApplied, false);

    const retryResponse = createResponse();
    await addDemoWalletCredits(request, retryResponse);
    assert.equal(retryResponse.statusCode, 200);
    assert.equal(retryResponse.body.wallet.balance, 3000);
    assert.equal(retryResponse.body.alreadyApplied, true);
    assert.equal(transactionWrites, 1);

    const conflictingRetryResponse = createResponse();
    await addDemoWalletCredits(
      { ...request, body: { amount: 5000 } },
      conflictingRetryResponse
    );
    assert.equal(conflictingRetryResponse.statusCode, 409);
    assert.equal(balance, 3000);
    assert.equal(transactionWrites, 1);
  } finally {
    mongoose.startSession = originalStartSession;
    Wallet.findOne = originalWalletFindOne;
    Wallet.findOneAndUpdate = originalWalletFindOneAndUpdate;
    Transaction.findOne = originalTransactionFindOne;
    Transaction.create = originalTransactionCreate;
    restoreEnvironment(originalEnvironment);
  }
});

test("demo wallet funding rejects unapproved amounts and transaction schema permits topups only without bookings", async function () {
  const originalEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    enabled: process.env.ENABLE_DEMO_WALLET_FUNDING,
    uri: process.env.MONGODB_URI,
  };
  const originalStartSession = mongoose.startSession;
  let sessionStarted = false;
  process.env.NODE_ENV = "development";
  process.env.ENABLE_DEMO_WALLET_FUNDING = "true";
  process.env.MONGODB_URI = "mongodb://localhost:27017/sahulat_demo_test";
  mongoose.startSession = async function () {
    sessionStarted = true;
    throw new Error("An invalid amount must not start a database session");
  };

  try {
    const response = createResponse();
    await addDemoWalletCredits(
      { body: { amount: 2000 }, headers: { "idempotency-key": "request-2" }, user: { _id: "customer-1" } },
      response
    );
    assert.equal(response.statusCode, 400);
    assert.equal(sessionStarted, false);

    const missingKeyResponse = createResponse();
    await addDemoWalletCredits(
      { body: { amount: 1000 }, headers: {}, user: { _id: "customer-1" } },
      missingKeyResponse
    );
    assert.equal(missingKeyResponse.statusCode, 400);
    assert.equal(sessionStarted, false);

    const topup = new Transaction({
      user: new mongoose.Types.ObjectId(),
      type: "topup",
      amount: 1000,
      idempotencyKey: "test-topup",
    });
    await assert.doesNotReject(topup.validate());

    const payment = new Transaction({
      user: new mongoose.Types.ObjectId(),
      type: "payment",
      amount: 1000,
      idempotencyKey: "test-payment",
    });
    await assert.rejects(payment.validate(), (error) => Boolean(error.errors.booking));
  } finally {
    mongoose.startSession = originalStartSession;
    restoreEnvironment(originalEnvironment);
  }
});

function createResponse() {
  return {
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
}

function restoreEnvironment(originalEnvironment) {
  if (originalEnvironment.nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalEnvironment.nodeEnv;
  if (originalEnvironment.enabled === undefined) delete process.env.ENABLE_DEMO_WALLET_FUNDING;
  else process.env.ENABLE_DEMO_WALLET_FUNDING = originalEnvironment.enabled;
  if (originalEnvironment.uri === undefined) delete process.env.MONGODB_URI;
  else process.env.MONGODB_URI = originalEnvironment.uri;
}
