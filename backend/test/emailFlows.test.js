import assert from "node:assert/strict";
import { after, test } from "node:test";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { createSmtpStub } from "./support/smtpStub.js";

const smtp = await createSmtpStub();
const envBefore = {};
const testEnv = {
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: String(smtp.port),
  SMTP_USER: "local-test-user",
  SMTP_PASS: "local-test-password",
  EMAIL_FROM: "Sahulat Test <notifications@local.test>",
  JWT_SECRET: "local-email-flow-test-secret",
  CLIENT_URL: "http://localhost:5173",
  NODE_ENV: "test",
  ADMIN_INVITE_CODE: "local-test-invite",
  GOOGLE_CLIENT_ID: "local-google-client-id",
  GOOGLE_CLIENT_SECRET: "local-google-client-secret",
  GOOGLE_CALLBACK_URL: "http://localhost:5000/api/auth/google/callback",
};

for (const [name, value] of Object.entries(testEnv)) {
  envBefore[name] = process.env[name];
  process.env[name] = value;
}

const [
  authController,
  passportModule,
  providerController,
  bookingController,
  UserModule,
  ProfileModule,
  BookingModule,
  ServiceModule,
  CounterModule,
  NotificationModule,
  cloudinaryModule,
] = await Promise.all([
  import("../controllers/authController.js"),
  import("../config/passport.js"),
  import("../controllers/providerController.js"),
  import("../controllers/bookingController.js"),
  import("../models/User.js"),
  import("../models/ProviderProfile.js"),
  import("../models/Booking.js"),
  import("../models/Service.js"),
  import("../models/Counter.js"),
  import("../models/Notification.js"),
  import("../config/cloudinary.js"),
]);

const User = UserModule.default;
const ProviderProfile = ProfileModule.default;
const Booking = BookingModule.default;
const Service = ServiceModule.default;
const Counter = CounterModule.default;
const Notification = NotificationModule.default;
const cloudinary = cloudinaryModule.default;

const response = function () {
  return {
    statusCode: null,
    body: null,
    redirectUrl: null,
    status: function (statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json: function (body) {
      this.body = body;
      return this;
    },
    cookie: function () {},
    redirect: function (url) {
      this.redirectUrl = url;
      return this;
    },
  };
};

const messageHas = function (message, value) {
  return message.includes(value);
};

after(async function () {
  await smtp.close();
  for (const [name, value] of Object.entries(envBefore)) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
});

test("signup, provider decisions, and booking lifecycle send only local test emails", async function () {
  const originalUserFindOne = User.findOne;
  const originalUserCreate = User.create;
  const originalProfileFindOne = ProviderProfile.findOne;
  const originalProfileCreate = ProviderProfile.create;
  const originalProfileFindById = ProviderProfile.findById;
  const originalServiceFindOne = Service.findOne;
  const originalCounterUpdate = Counter.findByIdAndUpdate;
  const originalBookingCreate = Booking.create;
  const originalBookingFindById = Booking.findById;
  const originalUserFind = User.find;
  const originalNotificationCreate = Notification.create;
  const originalCloudinaryConfig = cloudinary.config();
  const originalUploadStream = cloudinary.uploader.upload_stream;

  const customerId = new mongoose.Types.ObjectId().toString();
  const providerId = new mongoose.Types.ObjectId().toString();
  const serviceId = new mongoose.Types.ObjectId().toString();
  const profileId = new mongoose.Types.ObjectId().toString();
  const bookingId = new mongoose.Types.ObjectId().toString();
  const adminId = new mongoose.Types.ObjectId().toString();
  const customerEmail = "customer@local.test";
  const providerEmail = "provider@local.test";
  let createdUser;
  let profileLookupCount = 0;
  let bookingLookupCount = 0;
  let booking;
  const service = {
    _id: serviceId,
    name: "Water Tank Cleaner",
    category: "Cleaning",
    price: 2500,
    priceType: "fixed",
  };
  const profile = {
    _id: profileId,
    user: providerId,
    verificationStatus: "pending",
    isAvailable: true,
    categories: ["Cleaning"],
    serviceAreas: ["Lahore"],
    reviewHistory: [],
    save: async function () {},
  };

  try {
    User.findOne = async function (query) {
      return createdUser && query.email === createdUser.email
        ? createdUser
        : null;
    };
    User.create = async function (user) {
      createdUser = {
        ...user,
        _id: customerId,
        isActive: true,
      };
      return createdUser;
    };

    const registration = response();
    await authController.registerUser(
      {
        body: {
          name: "Test <Customer>",
          email: customerEmail,
          password: "SafePassword123",
          role: "customer",
        },
      },
      registration
    );
    assert.equal(registration.statusCode, 201);
    await smtp.waitForCount(1);
    assert.ok(messageHas(smtp.messages[0], customerEmail));
    assert.ok(messageHas(smtp.messages[0], "Welcome to Sahulat"));
    assert.ok(messageHas(smtp.messages[0], "&lt;Customer&gt;"));
    assert.ok(!messageHas(smtp.messages[0], "<Customer>"));

    const duplicateRegistration = response();
    await authController.registerUser(
      {
        body: {
          name: "Duplicate Customer",
          email: customerEmail,
          password: "SafePassword123",
          role: "customer",
        },
      },
      duplicateRegistration
    );
    assert.equal(duplicateRegistration.statusCode, 409);
    assert.equal(smtp.messages.length, 1, "failed signup must not send a welcome email");

    const passwordHash = await bcrypt.hash("SafePassword123", 4);
    createdUser.password = passwordHash;
    const login = response();
    await authController.loginUser(
      { body: { email: customerEmail, password: "SafePassword123" } },
      login
    );
    assert.equal(login.statusCode, 200);
    assert.equal(smtp.messages.length, 1, "login must not send another welcome email");

    const adminSignup = response();
    await authController.registerAdmin(
      {
        body: {
          name: "Test Admin",
          email: "admin@local.test",
          password: "SafePassword123",
          inviteCode: "local-test-invite",
        },
      },
      adminSignup
    );
    assert.equal(adminSignup.statusCode, 201);
    await smtp.waitForCount(2);
    assert.ok(messageHas(smtp.messages[1], "admin@local.test"));
    assert.ok(messageHas(smtp.messages[1], "Welcome to Sahulat"));

    const googleStrategy = passportModule.default._strategies.google;
    const googleRequest = {
      googleOAuthContext: { mode: "register", role: "provider" },
    };
    User.findOne = async function () {
      return null;
    };
    User.create = async function (user) {
      return {
        ...user,
        _id: providerId,
        isActive: true,
      };
    };
    const googleUser = await new Promise(function (resolve, reject) {
      googleStrategy._verify(
        googleRequest,
        "",
        "",
        {
          emails: [{ value: "google-new@local.test" }],
          _json: { email_verified: true },
          displayName: "Google Test",
        },
        function (error, user) {
          if (error) reject(error);
          else resolve(user);
        }
      );
    });
    assert.equal(googleRequest.googleOAuthContext.isNewUser, true);

    const googleSignup = response();
    authController.googleLoginSuccess(
      { user: googleUser, googleOAuthContext: googleRequest.googleOAuthContext },
      googleSignup
    );
    await smtp.waitForCount(3);
    assert.ok(messageHas(smtp.messages[2], "google-new@local.test"));
    const googleLogin = response();
    authController.googleLoginSuccess(
      { user: googleUser, googleOAuthContext: { mode: "login" } },
      googleLogin
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(smtp.messages.length, 3, "existing Google login must not send a welcome email");

    cloudinary.config({
      cloud_name: "local-test",
      api_key: "local-test",
      api_secret: "local-test",
    });
    cloudinary.uploader.upload_stream = function (options, callback) {
      return {
        end: function () {
          callback(null, {
            secure_url: "https://example.invalid/local-document",
            public_id: "local-document",
          });
        },
      };
    };
    ProviderProfile.findOne = async function () {
      return null;
    };
    ProviderProfile.create = async function (data) {
      Object.assign(profile, data, { _id: profileId });
      return profile;
    };
    ProviderProfile.findById = function () {
      profileLookupCount += 1;
      if (profileLookupCount % 2 === 1) {
        return Promise.resolve(profile);
      }
      const query = {
        populate: function () {
          return query;
        },
        then: function (resolve, reject) {
          return Promise.resolve({
            ...profile,
            user: {
              _id: providerId,
              name: "Test Provider",
              email: providerEmail,
            },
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
      return { select: async function () { return []; } };
    };
    Notification.create = async function (notification) {
      return notification;
    };

    const application = response();
    await providerController.applyAsProvider(
      {
        user: { _id: providerId, name: "Test Provider", email: providerEmail },
        body: {
          phone: "555-0100",
          categories: JSON.stringify(["Cleaning"]),
          serviceAreas: JSON.stringify(["Lahore"]),
        },
        files: [{ buffer: Buffer.from("local test"), mimetype: "application/pdf" }],
      },
      application
    );
    assert.equal(application.statusCode, 201);
    await smtp.waitForCount(4);
    assert.ok(messageHas(smtp.messages[3], providerEmail));
    assert.ok(messageHas(smtp.messages[3], "Provider application received"));

    const whitespaceRejection = response();
    await providerController.reviewProviderApplication(
      {
        user: { _id: adminId },
        params: { id: profileId },
        body: { decision: "rejected", rejectionReason: "  \t " },
      },
      whitespaceRejection
    );
    assert.equal(whitespaceRejection.statusCode, 400);
    assert.equal(profile.reviewHistory.length, 0);
    assert.equal(smtp.messages.length, 4);

    const rejection = response();
    await providerController.reviewProviderApplication(
      {
        user: { _id: adminId },
        params: { id: profileId },
        body: {
          decision: "rejected",
          rejectionReason: "  Please add <valid> documents  ",
        },
      },
      rejection
    );
    assert.equal(rejection.statusCode, 200);
    assert.equal(profile.rejectionReason, "Please add <valid> documents");
    assert.equal(profile.reviewHistory.length, 1);
    assert.equal(profile.reviewHistory[0].decision, "rejected");
    assert.equal(
      profile.reviewHistory[0].rejectionReason,
      "Please add <valid> documents"
    );
    await smtp.waitForCount(5);
    assert.ok(messageHas(smtp.messages[4], "Please add &lt;valid&gt; documents"));

    const approval = response();
    await providerController.reviewProviderApplication(
      {
        user: { _id: adminId },
        params: { id: profileId },
        body: { decision: "approved" },
      },
      approval
    );
    assert.equal(approval.statusCode, 200);
    assert.equal(profile.rejectionReason, "");
    assert.equal(profile.reviewHistory.length, 2);
    assert.equal(profile.reviewHistory[0].rejectionReason, "Please add <valid> documents");
    assert.equal(profile.reviewHistory[1].decision, "approved");
    await smtp.waitForCount(6);
    assert.ok(messageHas(smtp.messages[5], "Your provider application is approved"));

    const repeatedApproval = response();
    await providerController.reviewProviderApplication(
      {
        user: { _id: adminId },
        params: { id: profileId },
        body: { decision: "approved" },
      },
      repeatedApproval
    );
    assert.equal(repeatedApproval.statusCode, 200);
    assert.equal(profile.reviewHistory.length, 2);
    assert.equal(smtp.messages.length, 6);

    profile.verificationStatus = "rejected";
    profile.rejectionReason = "Legacy rejection reason";
    profile.reviewHistory = [];
    const legacyApproval = response();
    await providerController.reviewProviderApplication(
      {
        user: { _id: adminId },
        params: { id: profileId },
        body: { decision: "approved" },
      },
      legacyApproval
    );
    assert.equal(legacyApproval.statusCode, 200);
    assert.equal(profile.reviewHistory.length, 2);
    assert.equal(profile.reviewHistory[0].decision, "rejected");
    assert.equal(profile.reviewHistory[0].rejectionReason, "Legacy rejection reason");
    assert.equal(profile.reviewHistory[0].reviewedBy, null);
    assert.equal(profile.reviewHistory[0].reviewedAt, null);
    assert.equal(profile.reviewHistory[1].decision, "approved");
    await smtp.waitForCount(7);

    Service.findOne = async function () {
      return service;
    };
    ProviderProfile.findOne = async function () {
      return { ...profile, verificationStatus: "approved" };
    };
    User.findOne = async function () {
      return { _id: providerId, role: "provider", isActive: true };
    };
    Counter.findByIdAndUpdate = async function () {
      return { sequence: 12 };
    };
    booking = {
      _id: bookingId,
      trackingNumber: "SH-2026-0012",
      customer: customerId,
      provider: providerId,
      service: serviceId,
      status: "Requested",
      paymentStatus: "Unpaid",
      amount: service.price,
      serviceAddress: "Home, Lahore",
      scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
      statusHistory: [],
      save: async function () {},
    };
    const populatedBooking = {
      ...booking,
      customer: { _id: customerId, name: "Test Customer", email: customerEmail },
      provider: { _id: providerId, name: "Test Provider", email: providerEmail },
      service,
      statusHistory: [],
    };
    Booking.create = async function (data) {
      Object.assign(booking, data);
      return booking;
    };
    Booking.findById = function () {
      bookingLookupCount += 1;
      if (bookingLookupCount === 2) {
        return Promise.resolve(booking);
      }
      const result =
        bookingLookupCount === 1
          ? populatedBooking
          : { ...populatedBooking, status: booking.status };
      return {
        populate: function () {
          return this;
        },
        then: function (resolve, reject) {
          return Promise.resolve(result).then(resolve, reject);
        },
      };
    };

    const bookingResponse = response();
    await bookingController.createBooking(
      {
        user: { _id: customerId, role: "customer" },
        body: {
          serviceId,
          providerId,
          serviceAddress: "Home, Lahore",
          scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        },
      },
      bookingResponse
    );
    assert.equal(bookingResponse.statusCode, 201);
    await smtp.waitForCount(9);
    assert.ok(messageHas(smtp.messages[7], customerEmail));
    assert.ok(messageHas(smtp.messages[8], providerEmail));

    const statusResponse = response();
    await bookingController.updateBookingStatus(
      {
        params: { id: bookingId },
        user: { _id: providerId, role: "provider" },
        body: { status: "Accepted" },
      },
      statusResponse
    );
    assert.equal(statusResponse.statusCode, 200);
    await smtp.waitForCount(10);
    assert.ok(messageHas(smtp.messages[9], customerEmail));
    assert.ok(messageHas(smtp.messages[9], "Accepted"));
    assert.equal(smtp.messages.length, 10);
  } finally {
    User.findOne = originalUserFindOne;
    User.create = originalUserCreate;
    ProviderProfile.findOne = originalProfileFindOne;
    ProviderProfile.create = originalProfileCreate;
    ProviderProfile.findById = originalProfileFindById;
    Service.findOne = originalServiceFindOne;
    Counter.findByIdAndUpdate = originalCounterUpdate;
    Booking.create = originalBookingCreate;
    Booking.findById = originalBookingFindById;
    User.find = originalUserFind;
    Notification.create = originalNotificationCreate;
    cloudinary.config(originalCloudinaryConfig);
    cloudinary.uploader.upload_stream = originalUploadStream;
  }
});
