import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import {
  createReview,
  getMyReviews,
  getProviderReviews,
} from "../controllers/reviewController.js";
import Booking from "../models/Booking.js";
import ProviderProfile from "../models/ProviderProfile.js";
import Review from "../models/Review.js";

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

test("completed booking owner can submit one validated review and updates genuine rating totals", async function () {
  const originals = {
    bookingFindById: Booking.findById,
    reviewFindOne: Review.findOne,
    reviewCreate: Review.create,
    reviewAggregate: Review.aggregate,
    profileUpdate: ProviderProfile.findOneAndUpdate,
  };
  const bookingId = new mongoose.Types.ObjectId().toString();
  const customerId = new mongoose.Types.ObjectId().toString();
  const providerId = new mongoose.Types.ObjectId().toString();
  const booking = {
    _id: bookingId,
    customer: customerId,
    provider: providerId,
    status: "Completed",
  };
  const createdReview = {
    _id: new mongoose.Types.ObjectId().toString(),
    booking: bookingId,
    customer: customerId,
    provider: providerId,
    rating: 5,
    comment: "Excellent work",
  };
  let reviewData;
  let aggregatePipeline;
  let profileFilter;
  let profileUpdate;

  Booking.findById = async function () {
    return booking;
  };
  Review.findOne = async function () {
    return null;
  };
  Review.create = async function (data) {
    reviewData = data;
    return createdReview;
  };
  Review.aggregate = async function (pipeline) {
    aggregatePipeline = pipeline;
    return [{ averageRating: 4.5, totalReviews: 2 }];
  };
  ProviderProfile.findOneAndUpdate = async function (filter, update) {
    profileFilter = filter;
    profileUpdate = update;
  };

  try {
    const res = response();
    await createReview(
      {
        user: { _id: customerId },
        body: {
          bookingId,
          rating: "5",
          comment: "  Excellent work  ",
        },
      },
      res
    );

    assert.equal(res.statusCode, 201);
    assert.deepEqual(reviewData, {
      booking: bookingId,
      customer: customerId,
      provider: providerId,
      rating: 5,
      comment: "Excellent work",
    });
    assert.equal(aggregatePipeline[0].$match.provider, providerId);
    assert.deepEqual(profileFilter, { user: providerId });
    assert.deepEqual(profileUpdate, {
      averageRating: 4.5,
      totalReviews: 2,
    });
  } finally {
    Booking.findById = originals.bookingFindById;
    Review.findOne = originals.reviewFindOne;
    Review.create = originals.reviewCreate;
    Review.aggregate = originals.reviewAggregate;
    ProviderProfile.findOneAndUpdate = originals.profileUpdate;
  }
});

test("review rejects invalid input, non-completed bookings, foreign bookings, and duplicates", async function () {
  const originalBookingFindById = Booking.findById;
  const originalReviewFindOne = Review.findOne;
  const originalReviewCreate = Review.create;
  const bookingId = new mongoose.Types.ObjectId().toString();
  const customerId = new mongoose.Types.ObjectId().toString();
  const foreignCustomerId = new mongoose.Types.ObjectId().toString();
  const booking = {
    _id: bookingId,
    customer: customerId,
    provider: new mongoose.Types.ObjectId(),
    status: "Completed",
  };
  let createCount = 0;
  Booking.findById = async function () {
    return booking;
  };
  Review.findOne = async function () {
    return null;
  };
  Review.create = async function () {
    createCount += 1;
    return {};
  };

  try {
    const invalidRating = response();
    await createReview(
      {
        user: { _id: customerId },
        body: { bookingId, rating: 6, comment: "Good work" },
      },
      invalidRating
    );
    assert.equal(invalidRating.statusCode, 400);

    const invalidComment = response();
    await createReview(
      {
        user: { _id: customerId },
        body: { bookingId, rating: 5, comment: {} },
      },
      invalidComment
    );
    assert.equal(invalidComment.statusCode, 400);

    booking.status = "In Progress";
    const incomplete = response();
    await createReview(
      {
        user: { _id: customerId },
        body: { bookingId, rating: 5, comment: "Good work" },
      },
      incomplete
    );
    assert.equal(incomplete.statusCode, 400);

    booking.status = "Completed";
    const foreign = response();
    await createReview(
      {
        user: { _id: foreignCustomerId },
        body: { bookingId, rating: 5, comment: "Good work" },
      },
      foreign
    );
    assert.equal(foreign.statusCode, 403);

    Review.findOne = async function () {
      return { _id: new mongoose.Types.ObjectId() };
    };
    const duplicate = response();
    await createReview(
      {
        user: { _id: customerId },
        body: { bookingId, rating: 5, comment: "Good work" },
      },
      duplicate
    );
    assert.equal(duplicate.statusCode, 409);
    assert.equal(createCount, 0);
  } finally {
    Booking.findById = originalBookingFindById;
    Review.findOne = originalReviewFindOne;
    Review.create = originalReviewCreate;
  }
});

test("provider reviews expose only approved active profiles", async function () {
  const originalProfileFindOne = ProviderProfile.findOne;
  const originalReviewFind = Review.find;
  const providerId = new mongoose.Types.ObjectId().toString();
  let profileQuery;
  let reviewQuery;

  ProviderProfile.findOne = function (query) {
    profileQuery = query;
    return {
      select: function (fields) {
        assert.equal(fields, "user bio categories averageRating totalReviews");
        return {
          populate: async function (options) {
            assert.deepEqual(options.match, {
              role: "provider",
              isActive: { $ne: false },
            });
            return {
              user: { _id: providerId, name: "Approved Provider" },
              bio: "Local work",
              categories: ["Cleaning"],
              averageRating: 4.5,
              totalReviews: 2,
            };
          },
        };
      },
    };
  };
  Review.find = function (query) {
    reviewQuery = query;
    return {
      populate: function () {
        return this;
      },
      sort: async function () {
        return [{ _id: "review-id", rating: 5 }];
      },
    };
  };

  try {
    const res = response();
    await getProviderReviews({ params: { providerId } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(profileQuery.verificationStatus, "approved");
    assert.deepEqual(reviewQuery, { provider: providerId });
    assert.equal(res.body.provider.name, "Approved Provider");
    assert.equal(res.body.averageRating, 4.5);
    assert.equal(res.body.totalReviews, 2);
  } finally {
    ProviderProfile.findOne = originalProfileFindOne;
    Review.find = originalReviewFind;
  }
});

test("customer review history returns only the authenticated customer's reviews", async function () {
  const originalReviewFind = Review.find;
  const customerId = new mongoose.Types.ObjectId().toString();
  let query;
  let populatedPaths = 0;

  Review.find = function (filter) {
    query = filter;
    return {
      populate: function (options) {
        populatedPaths += 1;
        if (populatedPaths === 1) {
          assert.equal(options.path, "booking");
        }
        return this;
      },
      sort: async function (sort) {
        assert.deepEqual(sort, { createdAt: -1 });
        return [{ _id: "review-id", booking: { trackingNumber: "SH-1" } }];
      },
    };
  };

  try {
    const res = response();
    await getMyReviews({ user: { _id: customerId } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(query, { customer: customerId });
    assert.equal(res.body.count, 1);
    assert.equal(populatedPaths, 2);
  } finally {
    Review.find = originalReviewFind;
  }
});
