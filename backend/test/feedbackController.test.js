import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import {
  createFeedback,
  getAllFeedback,
} from "../controllers/feedbackController.js";
import Feedback from "../models/Feedback.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";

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

test("authenticated feedback is validated, persisted, and notifies admins", async function () {
  const originalCreate = Feedback.create;
  const originalUserFind = User.find;
  const originalNotificationCreate = Notification.create;
  const userId = new mongoose.Types.ObjectId().toString();
  const adminId = new mongoose.Types.ObjectId().toString();
  let stored;
  const notifications = [];

  Feedback.create = async function (data) {
    stored = { ...data, _id: new mongoose.Types.ObjectId().toString() };
    return stored;
  };
  User.find = function (query) {
    assert.equal(query.role, "admin");
    return { select: async function () { return [{ _id: adminId }]; } };
  };
  Notification.create = async function (notification) {
    notifications.push(notification);
    return notification;
  };

  try {
    const res = response();
    await createFeedback(
      {
        user: { _id: userId, name: "Test Customer" },
        body: {
          category: "suggestion",
          message: "Please add appointment reminders.",
        },
      },
      res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(stored.user, userId);
    assert.equal(stored.category, "suggestion");
    assert.equal(stored.message, "Please add appointment reminders.");
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].recipient, adminId);
  } finally {
    Feedback.create = originalCreate;
    User.find = originalUserFind;
    Notification.create = originalNotificationCreate;
  }
});

test("feedback rejects invalid category and short messages without persistence", async function () {
  const originalCreate = Feedback.create;
  let createCount = 0;
  Feedback.create = async function () {
    createCount += 1;
    return {};
  };

  try {
    const invalidCategory = response();
    await createFeedback(
      {
        user: { _id: new mongoose.Types.ObjectId() },
        body: { category: "review", message: "A useful message" },
      },
      invalidCategory
    );
    assert.equal(invalidCategory.statusCode, 400);

    const shortMessage = response();
    await createFeedback(
      {
        user: { _id: new mongoose.Types.ObjectId() },
        body: { category: "other", message: "No" },
      },
      shortMessage
    );
    assert.equal(shortMessage.statusCode, 400);
    assert.equal(createCount, 0);
  } finally {
    Feedback.create = originalCreate;
  }
});

test("admin feedback view returns entries with their author details", async function () {
  const originalFind = Feedback.find;
  const entries = [{ _id: "feedback-id", message: "Test", user: { role: "provider" } }];

  Feedback.find = function () {
    return {
      populate: function (path, fields) {
        assert.equal(path, "user");
        assert.equal(fields, "name email role");
        return this;
      },
      sort: async function (sort) {
        assert.deepEqual(sort, { createdAt: -1 });
        return entries;
      },
    };
  };

  try {
    const res = response();
    await getAllFeedback({}, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.feedback[0].user.role, "provider");
  } finally {
    Feedback.find = originalFind;
  }
});
