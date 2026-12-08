import assert from "node:assert/strict";
import { test } from "node:test";
import cloudinary from "../config/cloudinary.js";
import mongoose from "mongoose";
import { payForBooking } from "../controllers/walletController.js";
import { applyAsProvider, reviewProviderApplication } from "../controllers/providerController.js";
import { createService, updateService } from "../controllers/serviceController.js";
import Booking from "../models/Booking.js";
import Transaction from "../models/Transaction.js";
import Wallet from "../models/Wallet.js";
import Notification from "../models/Notification.js";
import ProviderProfile from "../models/ProviderProfile.js";
import Service from "../models/Service.js";
import User from "../models/User.js";
import { notifyAdmins } from "../utils/createNotification.js";

const response = function () {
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
};

test("admin notifications persist for active admins while tolerating legacy active flags", async function () {
  const originalUserFind = User.find;
  const originalNotificationCreate = Notification.create;
  const adminId = "507f1f77bcf86cd799439011";
  const created = [];
  let userQuery;

  User.find = function (query) {
    userQuery = query;
    return {
      select: async function () {
        return [{ _id: adminId }];
      },
    };
  };
  Notification.create = async function (notification) {
    created.push(notification);
    return notification;
  };

  try {
    await notifyAdmins({
      title: "Test admin notification",
      message: "Local-only test",
      type: "system",
    });

    assert.deepEqual(userQuery, {
      role: "admin",
      isActive: { $ne: false },
    });
    assert.equal(created.length, 1);
    assert.equal(created[0].recipient, adminId);
  } finally {
    User.find = originalUserFind;
    Notification.create = originalNotificationCreate;
  }
});

test("provider service submission notifies admins without changing pending approval", async function () {
  const originalServiceCreate = Service.create;
  const originalUserFind = User.find;
  const originalNotificationCreate = Notification.create;
  const originalCloudinaryConfig = cloudinary.config();
  const originalUploadStream = cloudinary.uploader.upload_stream;
  const adminId = "507f1f77bcf86cd799439011";
  const createdNotifications = [];
  let createdServiceData;

  cloudinary.config({
    cloud_name: "local-test",
    api_key: "local-test",
    api_secret: "local-test",
  });
  cloudinary.uploader.upload_stream = function (options, callback) {
    return {
      end: function () {
        callback(null, {
          secure_url: "https://example.invalid/service-image",
          public_id: "local-test-image",
        });
      },
    };
  };
  Service.create = async function (data) {
    createdServiceData = data;
    return { ...data, _id: "507f1f77bcf86cd799439022" };
  };
  User.find = function () {
    return {
      select: async function () {
        return [{ _id: adminId }];
      },
    };
  };
  Notification.create = async function (notification) {
    createdNotifications.push(notification);
    return notification;
  };

  try {
    const res = response();
    await createService(
      {
        user: {
          _id: "507f1f77bcf86cd799439033",
          name: "Test Provider",
          role: "provider",
        },
        body: {
          name: "Water Tank Cleaner",
          description: "Tank cleaning service",
          category: "Cleaning",
          price: "2500",
          priceType: "fixed",
        },
        file: {
          buffer: Buffer.from("local image"),
          mimetype: "image/jpeg",
        },
      },
      res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.service.approvalStatus, "pending");
    assert.equal(
      createdServiceData.imageUrl,
      "https://example.invalid/service-image"
    );
    assert.equal(createdNotifications.length, 1);
    assert.equal(createdNotifications[0].recipient, adminId);
    assert.equal(createdNotifications[0].title, "New service submitted");
  } finally {
    Service.create = originalServiceCreate;
    User.find = originalUserFind;
    Notification.create = originalNotificationCreate;
    cloudinary.config(originalCloudinaryConfig);
    cloudinary.uploader.upload_stream = originalUploadStream;
  }
});

test("service approval notifies its provider creator only when status changes", async function () {
  const originalServiceFindById = Service.findById;
  const originalServiceFindByIdAndUpdate = Service.findByIdAndUpdate;
  const originalUserFindOne = User.findOne;
  const originalNotificationCreate = Notification.create;
  const serviceId = "507f1f77bcf86cd799439044";
  const providerId = "507f1f77bcf86cd799439055";
  const previous = {
    approvalStatus: "pending",
    isApproved: false,
    createdBy: providerId,
  };
  const updated = {
    _id: serviceId,
    name: "Water Tank Cleaner",
    approvalStatus: "approved",
    isApproved: true,
    createdBy: providerId,
  };
  const notifications = [];

  Service.findById = function () {
    return {
      select: async function () {
        return previous;
      },
    };
  };
  Service.findByIdAndUpdate = async function () {
    return updated;
  };
  User.findOne = function () {
    return {
      select: async function () {
        return { _id: providerId };
      },
    };
  };
  Notification.create = async function (notification) {
    notifications.push(notification);
    return notification;
  };

  try {
    const res = response();
    await updateService(
      {
        params: { id: serviceId },
        user: { _id: "507f1f77bcf86cd799439066", role: "admin" },
        body: { approvalStatus: "approved" },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].recipient, providerId);
    assert.equal(notifications[0].title, "Service approved");
  } finally {
    Service.findById = originalServiceFindById;
    Service.findByIdAndUpdate = originalServiceFindByIdAndUpdate;
    User.findOne = originalUserFindOne;
    Notification.create = originalNotificationCreate;
  }
});

test("provider application submission and review notify the correct roles", async function () {
  const originalCloudinaryConfig = cloudinary.config();
  const originalUploadStream = cloudinary.uploader.upload_stream;
  const originalProfileFindOne = ProviderProfile.findOne;
  const originalProfileCreate = ProviderProfile.create;
  const originalProfileFindById = ProviderProfile.findById;
  const originalUserFind = User.find;
  const originalNotificationCreate = Notification.create;
  const providerId = "507f1f77bcf86cd799439077";
  const profileId = "507f1f77bcf86cd799439088";
  const adminId = "507f1f77bcf86cd799439099";
  const notifications = [];
  let reviewFindCount = 0;
  const profile = {
    _id: profileId,
    user: providerId,
    verificationStatus: "pending",
    rejectionReason: "",
    reviewHistory: [],
    save: async function () {},
  };

  cloudinary.config({
    cloud_name: "local-test",
    api_key: "local-test",
    api_secret: "local-test",
  });
  cloudinary.uploader.upload_stream = function (options, callback) {
    return {
      end: function () {
        callback(null, {
          secure_url: "https://example.invalid/test-document",
          public_id: "local-test-document",
        });
      },
    };
  };
  ProviderProfile.findOne = async function () {
    return null;
  };
  ProviderProfile.create = async function (data) {
    return { ...data, _id: profileId };
  };
  ProviderProfile.findById = function () {
    reviewFindCount += 1;
    if (reviewFindCount % 2 === 1) {
      return Promise.resolve(profile);
    }

    const query = {
      populate: function () {
        return query;
      },
      then: function (resolve, reject) {
        return Promise.resolve({
          ...profile,
          user: { _id: providerId, name: "Test Provider" },
          reviewHistory: profile.reviewHistory.map((entry) => ({
            ...entry,
            reviewedBy: { _id: adminId, name: "Test Admin" },
          })),
        }).then(resolve, reject);
      },
    };
    return query;
  };
  User.find = function () {
    return {
      select: async function () {
        return [{ _id: adminId }];
      },
    };
  };
  Notification.create = async function (notification) {
    notifications.push(notification);
    return notification;
  };

  try {
    const applicationResponse = response();
    await applyAsProvider(
      {
        user: { _id: providerId, name: "Test Provider", role: "provider" },
        body: {
          phone: "555-0100",
          bio: "",
          categories: JSON.stringify(["Water Tank Cleaner"]),
          serviceAreas: JSON.stringify(["Lahore"]),
        },
        files: [{ buffer: Buffer.from("local test"), mimetype: "application/pdf" }],
      },
      applicationResponse
    );

    assert.equal(applicationResponse.statusCode, 201);
    assert.equal(notifications[0].recipient, adminId);
    assert.equal(notifications[0].title, "New provider application");

    const rejectionResponse = response();
    await reviewProviderApplication(
      {
        user: { _id: adminId },
        params: { id: profileId },
        body: {
          decision: "rejected",
          rejectionReason: "  Add a clearer identity document  ",
        },
      },
      rejectionResponse
    );

    assert.equal(rejectionResponse.statusCode, 200);
    assert.equal(notifications[1].recipient, providerId);
    assert.match(notifications[1].message, /Add a clearer identity document/);
    assert.equal(profile.reviewHistory[0].decision, "rejected");
    assert.equal(
      profile.reviewHistory[0].rejectionReason,
      "Add a clearer identity document"
    );

    const approvalResponse = response();
    await reviewProviderApplication(
      {
        user: { _id: adminId },
        params: { id: profileId },
        body: { decision: "approved" },
      },
      approvalResponse
    );

    assert.equal(approvalResponse.statusCode, 200);
    assert.equal(
      notifications[2].recipient?._id || notifications[2].recipient,
      providerId
    );
    assert.equal(notifications[2].title, "Provider application approved");
    assert.equal(profile.rejectionReason, "");
    assert.equal(profile.reviewHistory.length, 2);
    assert.equal(
      profile.reviewHistory[0].rejectionReason,
      "Add a clearer identity document"
    );
    assert.equal(profile.reviewHistory[1].decision, "approved");
    assert.equal(notifications.length, 3);
  } finally {
    cloudinary.config(originalCloudinaryConfig);
    cloudinary.uploader.upload_stream = originalUploadStream;
    ProviderProfile.findOne = originalProfileFindOne;
    ProviderProfile.create = originalProfileCreate;
    ProviderProfile.findById = originalProfileFindById;
    User.find = originalUserFind;
    Notification.create = originalNotificationCreate;
  }
});

test("successful booking payment notifies customer, provider, and admins after commit", async function () {
  const originals = {
    startSession: mongoose.startSession,
    transactionFindOne: Transaction.findOne,
    transactionCreate: Transaction.create,
    bookingFindOne: Booking.findOne,
    walletFindOneAndUpdate: Wallet.findOneAndUpdate,
    userFind: User.find,
    notificationCreate: Notification.create,
  };
  const bookingId = new mongoose.Types.ObjectId().toString();
  const customerId = new mongoose.Types.ObjectId().toString();
  const providerId = new mongoose.Types.ObjectId().toString();
  const adminId = new mongoose.Types.ObjectId().toString();
  const notifications = [];
  let transactionQuery;
  let walletQuery;
  let walletUpdate;
  const session = {
    withTransaction: async function (callback) {
      await callback();
    },
    endSession: async function () {},
  };
  const booking = {
    _id: bookingId,
    customer: customerId,
    provider: providerId,
    amount: 2500,
    trackingNumber: "SH-2026-0012",
    status: "Requested",
    paymentStatus: "Unpaid",
    save: async function () {},
  };

  mongoose.startSession = async function () {
    return session;
  };
  Transaction.findOne = function (query) {
    transactionQuery = query;
    return {
      session: async function () {
        return null;
      },
    };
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
    return { balance: 7500 };
  };
  Transaction.create = async function ([transaction]) {
    return [{ ...transaction, _id: new mongoose.Types.ObjectId().toString() }];
  };
  User.find = function (query) {
    assert.equal(query.role, "admin");
    return {
      select: async function () {
        return [{ _id: adminId }];
      },
    };
  };
  Notification.create = async function (notification) {
    notifications.push(notification);
    return notification;
  };

  try {
    const res = response();
    await payForBooking(
      {
        params: { bookingId },
        user: { _id: customerId, role: "customer" },
      },
      res
    );

    assert.equal(transactionQuery.user, customerId);
    assert.equal(res.statusCode, 200);
    assert.equal(booking.paymentStatus, "Paid");
    assert.deepEqual(walletQuery, {
      user: customerId,
      balance: { $gte: booking.amount },
    });
    assert.deepEqual(walletUpdate, { $inc: { balance: -booking.amount } });
    assert.deepEqual(
      notifications.map((notification) => notification.recipient),
      [customerId, providerId, adminId]
    );
    assert.ok(notifications.every((notification) => notification.type === "payment"));
  } finally {
    mongoose.startSession = originals.startSession;
    Transaction.findOne = originals.transactionFindOne;
    Transaction.create = originals.transactionCreate;
    Booking.findOne = originals.bookingFindOne;
    Wallet.findOneAndUpdate = originals.walletFindOneAndUpdate;
    User.find = originals.userFind;
    Notification.create = originals.notificationCreate;
  }
});
