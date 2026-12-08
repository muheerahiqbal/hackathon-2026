import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Counter from "../models/Counter.js";
import Notification from "../models/Notification.js";
import ProviderProfile from "../models/ProviderProfile.js";
import Service from "../models/Service.js";
import User from "../models/User.js";
import { createBooking } from "../controllers/bookingController.js";
import {
  getAvailableProvidersForService,
  getProviderApplications,
} from "../controllers/providerController.js";
import {
  providerOffersService,
  providerSupportsArea,
  providerServesAddress,
} from "../utils/providerEligibility.js";
import { getCustomerVisibleServiceFilter } from "../utils/serviceFilters.js";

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

test("provider eligibility normalizes category labels and matches service names", function () {
  assert.equal(
    providerOffersService(["  water-tank cleaner "], {
      name: "Water Tank Cleaner",
      category: "Cleaning",
    }),
    true
  );
  assert.equal(
    providerOffersService(["Electrical"], {
      name: "Water Tank Cleaner",
      category: "Cleaning",
    }),
    false
  );
});

test("service area matching uses whole phrases in either address direction", function () {
  assert.equal(
    providerServesAddress(["DHA Phase 5", "Lahore"], "House 10, DHA Phase 5, Lahore"),
    true
  );
  assert.equal(
    providerServesAddress(["DHA Phase 5"], "House 10, DHA Phase 50, Lahore"),
    false
  );
  assert.equal(providerServesAddress(["Lahore"], ""), false);
});

test("selected service area must match a saved area exactly after normalization", function () {
  assert.equal(providerSupportsArea(["DHA Phase 5"], "  dha phase 5 "), true);
  assert.equal(providerSupportsArea(["DHA Phase 5"], "DHA"), false);
  assert.equal(providerSupportsArea(["DHA Phase 5"], "Karachi"), false);
});

test("customer service filter excludes pending status even when a legacy flag is true", function () {
  const filter = getCustomerVisibleServiceFilter();

  assert.equal(filter.isActive, true);
  assert.ok(filter.$or.some((branch) => branch.approvalStatus === "approved"));
  assert.ok(
    filter.$or.some(
      (branch) =>
        branch.approvalStatus?.$in?.includes(null) &&
        branch.isApproved === true
    )
  );
  assert.equal(
    filter.$or.some(
      (branch) =>
        branch.isApproved === true && branch.approvalStatus === undefined
    ),
    false
  );
});

test("available-provider API returns only approved, active category and area matches using user IDs", async function () {
  const originalServiceFindOne = Service.findOne;
  const originalProfileFind = ProviderProfile.find;
  const serviceId = new mongoose.Types.ObjectId().toString();
  const eligibleUserId = new mongoose.Types.ObjectId().toString();
  const eligibleProfileId = new mongoose.Types.ObjectId().toString();
  const service = {
    _id: serviceId,
    name: "Water Tank Cleaner",
    category: "Cleaning",
  };
  const records = [
    {
      _id: eligibleProfileId,
      user: {
        _id: eligibleUserId,
        name: "Eligible Provider",
        role: "provider",
        isActive: true,
      },
      verificationStatus: "approved",
      isAvailable: true,
      categories: ["Water Tank Cleaner"],
      serviceAreas: ["DHA Phase 5", "Lahore"],
    },
    {
      user: {
        _id: new mongoose.Types.ObjectId().toString(),
        name: "Wrong Area",
        role: "provider",
        isActive: true,
      },
      verificationStatus: "approved",
      isAvailable: true,
      categories: ["Water Tank Cleaner"],
      serviceAreas: ["Karachi"],
    },
    {
      user: {
        _id: new mongoose.Types.ObjectId().toString(),
        name: "Wrong Category",
        role: "provider",
        isActive: true,
      },
      verificationStatus: "approved",
      isAvailable: true,
      categories: ["Electrical"],
      serviceAreas: ["Lahore"],
    },
    {
      user: {
        _id: new mongoose.Types.ObjectId().toString(),
        name: "Pending Provider",
        role: "provider",
        isActive: true,
      },
      verificationStatus: "pending",
      isAvailable: true,
      categories: ["Water Tank Cleaner"],
      serviceAreas: ["Lahore"],
    },
    {
      user: {
        _id: new mongoose.Types.ObjectId().toString(),
        name: "Rejected Provider",
        role: "provider",
        isActive: true,
      },
      verificationStatus: "rejected",
      isAvailable: true,
      categories: ["Water Tank Cleaner"],
      serviceAreas: ["Lahore"],
    },
    {
      user: {
        _id: new mongoose.Types.ObjectId().toString(),
        name: "Unavailable Provider",
        role: "provider",
        isActive: true,
      },
      verificationStatus: "approved",
      isAvailable: false,
      categories: ["Water Tank Cleaner"],
      serviceAreas: ["Lahore"],
    },
    {
      user: {
        _id: new mongoose.Types.ObjectId().toString(),
        name: "Inactive Provider",
        role: "provider",
        isActive: false,
      },
      verificationStatus: "approved",
      isAvailable: true,
      categories: ["Water Tank Cleaner"],
      serviceAreas: ["Lahore"],
    },
  ];
  let serviceFilter;
  let profileFilter;
  let userMatch;

  Service.findOne = function (query) {
    serviceFilter = query;
    return {
      select: async function (fields) {
        assert.equal(fields, "category name");
        return service;
      },
    };
  };
  ProviderProfile.find = function (query) {
    profileFilter = query;
    return {
      populate: async function (options) {
        userMatch = options.match;
        return records
          .filter(
            (profile) =>
              profile.verificationStatus === query.verificationStatus &&
              profile.isAvailable === query.isAvailable
          )
          .map((profile) => ({
            ...profile,
            user:
              profile.user?.role === options.match.role &&
              profile.user?.isActive === options.match.isActive
                ? profile.user
                : null,
          }));
      },
    };
  };

  try {
    const res = response();
    await getAvailableProvidersForService(
      {
        query: {
          serviceId,
          serviceAddress: "House 10, DHA Phase 5, Lahore",
        },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.providers, [
      {
        _id: eligibleUserId,
        name: "Eligible Provider",
        serviceAreas: ["DHA Phase 5", "Lahore"],
      },
    ]);
    assert.notEqual(res.body.providers[0]._id, eligibleProfileId);
    assert.equal(serviceFilter.isActive, true);
    assert.equal(profileFilter.verificationStatus, "approved");
    assert.equal(profileFilter.isAvailable, true);
    assert.deepEqual(userMatch, { role: "provider", isActive: true });

    const areaOptionsResponse = response();
    await getAvailableProvidersForService(
      { query: { serviceId } },
      areaOptionsResponse
    );
    assert.equal(areaOptionsResponse.statusCode, 200);
    assert.deepEqual(
      areaOptionsResponse.body.providers.map((provider) => provider.name),
      ["Eligible Provider", "Wrong Area"]
    );
    assert.deepEqual(
      areaOptionsResponse.body.providers[1].serviceAreas,
      ["Karachi"]
    );

    const selectedAreaResponse = response();
    await getAvailableProvidersForService(
      { query: { serviceId, serviceArea: "DHA Phase 5" } },
      selectedAreaResponse
    );
    assert.equal(selectedAreaResponse.statusCode, 200);
    assert.deepEqual(
      selectedAreaResponse.body.providers.map((provider) => provider._id),
      [eligibleUserId]
    );

    const partialAreaResponse = response();
    await getAvailableProvidersForService(
      { query: { serviceId, serviceArea: "DHA" } },
      partialAreaResponse
    );
    assert.equal(partialAreaResponse.statusCode, 200);
    assert.deepEqual(partialAreaResponse.body.providers, []);
  } finally {
    Service.findOne = originalServiceFindOne;
    ProviderProfile.find = originalProfileFind;
  }
});

test("admin provider applications expose category, area, availability, and account status", async function () {
  const originalProfileFind = ProviderProfile.find;
  const populatedPaths = [];
  const profile = {
    categories: ["Plumbing"],
    serviceAreas: ["Lahore"],
    isAvailable: true,
    user: { name: "Eligible Provider", email: "provider@local.test", isActive: true },
  };
  ProviderProfile.find = function () {
    const query = {
      populate: function (path, fields) {
        populatedPaths.push({ path, fields });
        return query;
      },
      sort: async function (sort) {
        assert.deepEqual(sort, { createdAt: -1 });
        return [profile];
      },
    };
    return query;
  };

  try {
    const res = response();
    await getProviderApplications({}, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.profiles[0].user.isActive, true);
    assert.deepEqual(res.body.profiles[0].categories, ["Plumbing"]);
    assert.deepEqual(res.body.profiles[0].serviceAreas, ["Lahore"]);
    assert.equal(res.body.profiles[0].isAvailable, true);
    assert.deepEqual(populatedPaths, [
      { path: "user", fields: "name email isActive" },
      { path: "reviewHistory.reviewedBy", fields: "name" },
    ]);
  } finally {
    ProviderProfile.find = originalProfileFind;
  }
});

test("customer can book with the user ID returned by eligible-provider API", async function () {
  const originals = {
    serviceFindOne: Service.findOne,
    profileFindOne: ProviderProfile.findOne,
    userFind: User.find,
    userFindOne: User.findOne,
    counterUpdate: Counter.findByIdAndUpdate,
    bookingCreate: Booking.create,
    bookingFindById: Booking.findById,
    notificationCreate: Notification.create,
  };
  const serviceId = new mongoose.Types.ObjectId().toString();
  const providerUserId = new mongoose.Types.ObjectId().toString();
  const customerId = new mongoose.Types.ObjectId().toString();
  const adminId = new mongoose.Types.ObjectId().toString();
  const bookingId = new mongoose.Types.ObjectId().toString();
  const service = {
    _id: serviceId,
    name: "Water Tank Cleaner",
    category: "Cleaning",
    price: 2500,
  };
  const profile = {
    user: providerUserId,
    verificationStatus: "approved",
    isAvailable: true,
    categories: ["Water Tank Cleaner"],
    serviceAreas: ["Lahore"],
  };
  const provider = {
    _id: providerUserId,
    role: "provider",
    isActive: true,
  };
  let createdBooking;
  let bookingCreateCount = 0;
  const createdNotifications = [];

  Service.findOne = async function () {
    return service;
  };
  ProviderProfile.findOne = async function (query) {
    assert.equal(query.user, providerUserId);
    assert.equal(query.verificationStatus, "approved");
    assert.equal(query.isAvailable, true);
    return profile;
  };
  User.findOne = async function (query) {
    assert.equal(query._id, providerUserId);
    assert.equal(query.role, "provider");
    assert.equal(query.isActive, true);
    return provider;
  };
  User.find = function () {
    return {
      select: async function () {
        return [{ _id: adminId }];
      },
    };
  };
  Counter.findByIdAndUpdate = async function () {
    return { sequence: 12 };
  };
  Booking.create = async function (booking) {
    bookingCreateCount += 1;
    createdBooking = { ...booking, _id: bookingId };
    return createdBooking;
  };
  Booking.findById = function () {
    const query = {
      populate: function () {
        return this;
      },
      then: function (resolve, reject) {
        return Promise.resolve({
          ...createdBooking,
          customer: { _id: customerId, name: "Customer" },
          provider: { _id: providerUserId, name: "Provider" },
          service,
        }).then(resolve, reject);
      },
    };
    return query;
  };
  Notification.create = async function (notification) {
    createdNotifications.push(notification);
    return notification;
  };

  try {
    const res = response();
    await createBooking(
      {
        user: { _id: customerId, role: "customer" },
        body: {
          serviceId,
          providerId: providerUserId,
          serviceAddress: "House 10, Lahore",
          scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          description: "Clean the tank",
        },
      },
      res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(createdBooking.service, serviceId);
    assert.equal(createdBooking.provider, providerUserId);
    assert.equal(res.body.booking.provider._id, providerUserId);
    assert.deepEqual(
      createdNotifications.map((notification) => notification.recipient),
      [providerUserId, customerId, adminId]
    );
    assert.equal(createdNotifications.length, 3);

    profile.serviceAreas = ["Karachi"];
    const outsideAreaResponse = response();
    await createBooking(
      {
        user: { _id: customerId, role: "customer" },
        body: {
          serviceId,
          providerId: providerUserId,
          serviceAddress: "House 10, Lahore",
          scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          description: "Clean the tank",
        },
      },
      outsideAreaResponse
    );

    assert.equal(outsideAreaResponse.statusCode, 400);
    assert.equal(
      outsideAreaResponse.body.message,
      "This provider does not serve the requested service area"
    );
    assert.equal(bookingCreateCount, 1);

    profile.serviceAreas = ["Lahore"];
    const selectedAreaResponse = response();
    const fullServiceAddress = "Apartment 22, Street 8";
    await createBooking(
      {
        user: { _id: customerId, role: "customer" },
        body: {
          serviceId,
          providerId: providerUserId,
          serviceAddress: fullServiceAddress,
          serviceArea: "Lahore",
          scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          description: "Clean the tank",
        },
      },
      selectedAreaResponse
    );
    assert.equal(selectedAreaResponse.statusCode, 201);
    assert.equal(createdBooking.serviceAddress, fullServiceAddress);
    assert.equal(createdBooking.serviceArea, undefined);
    assert.equal(bookingCreateCount, 2);

    const unsupportedAreaResponse = response();
    await createBooking(
      {
        user: { _id: customerId, role: "customer" },
        body: {
          serviceId,
          providerId: providerUserId,
          serviceAddress: "House 10, Lahore",
          serviceArea: "Karachi",
          scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          description: "Clean the tank",
        },
      },
      unsupportedAreaResponse
    );
    assert.equal(unsupportedAreaResponse.statusCode, 400);
    assert.equal(bookingCreateCount, 2);

    const partialAreaResponse = response();
    await createBooking(
      {
        user: { _id: customerId, role: "customer" },
        body: {
          serviceId,
          providerId: providerUserId,
          serviceAddress: "House 10, Lahore",
          serviceArea: "Lah",
          scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          description: "Clean the tank",
        },
      },
      partialAreaResponse
    );
    assert.equal(partialAreaResponse.statusCode, 400);
    assert.equal(bookingCreateCount, 2);
  } finally {
    Service.findOne = originals.serviceFindOne;
    ProviderProfile.findOne = originals.profileFindOne;
    User.find = originals.userFind;
    User.findOne = originals.userFindOne;
    Counter.findByIdAndUpdate = originals.counterUpdate;
    Booking.create = originals.bookingCreate;
    Booking.findById = originals.bookingFindById;
    Notification.create = originals.notificationCreate;
  }
});
