import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../controllers/notificationController.js";
import Notification from "../models/Notification.js";
import mongoose from "mongoose";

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

test("notification history and unread count are scoped to the signed-in user", async function () {
  const originalFind = Notification.find;
  const originalCountDocuments = Notification.countDocuments;
  const userId = new mongoose.Types.ObjectId().toString();
  const notifications = [
    { _id: "notification-1", recipient: userId, isRead: false },
    { _id: "notification-2", recipient: userId, isRead: true },
  ];
  let historyQuery;
  let countQuery;

  Notification.find = function (query) {
    historyQuery = query;
    return {
      sort: async function (sort) {
        assert.deepEqual(sort, { createdAt: -1 });
        return notifications;
      },
    };
  };
  Notification.countDocuments = async function (query) {
    countQuery = query;
    return 1;
  };

  try {
    const res = response();
    await getMyNotifications({ user: { _id: userId } }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.notifications, notifications);
    assert.equal(res.body.unreadCount, 1);
    assert.deepEqual(historyQuery, { recipient: userId });
    assert.deepEqual(countQuery, { recipient: userId, isRead: false });
  } finally {
    Notification.find = originalFind;
    Notification.countDocuments = originalCountDocuments;
  }
});

test("mark-read endpoints restrict writes to the authenticated recipient", async function () {
  const originalFindOneAndUpdate = Notification.findOneAndUpdate;
  const originalUpdateMany = Notification.updateMany;
  const userId = new mongoose.Types.ObjectId().toString();
  const notificationId = new mongoose.Types.ObjectId().toString();
  let singleUpdateQuery;
  let bulkUpdateQuery;

  Notification.findOneAndUpdate = async function (query, update, options) {
    singleUpdateQuery = query;
    assert.deepEqual(update, { $set: { isRead: true } });
    assert.deepEqual(options, { new: true });
    return { _id: notificationId, recipient: userId, isRead: true };
  };
  Notification.updateMany = async function (query, update) {
    bulkUpdateQuery = query;
    assert.deepEqual(update, { $set: { isRead: true } });
    return { modifiedCount: 2 };
  };

  try {
    const one = response();
    await markNotificationRead(
      { params: { id: notificationId }, user: { _id: userId } },
      one
    );
    assert.equal(one.statusCode, 200);
    assert.deepEqual(singleUpdateQuery, {
      _id: notificationId,
      recipient: userId,
    });

    const all = response();
    await markAllNotificationsRead({ user: { _id: userId } }, all);
    assert.equal(all.statusCode, 200);
    assert.deepEqual(bulkUpdateQuery, {
      recipient: userId,
      isRead: false,
    });
  } finally {
    Notification.findOneAndUpdate = originalFindOneAndUpdate;
    Notification.updateMany = originalUpdateMany;
  }
});

test("mark-read returns not found for a notification owned by another user", async function () {
  const originalFindOneAndUpdate = Notification.findOneAndUpdate;
  const notificationId = new mongoose.Types.ObjectId().toString();
  const requesterId = new mongoose.Types.ObjectId().toString();
  let query;

  Notification.findOneAndUpdate = async function (filter) {
    query = filter;
    return null;
  };

  try {
    const res = response();
    await markNotificationRead(
      { params: { id: notificationId }, user: { _id: requesterId } },
      res
    );

    assert.equal(res.statusCode, 404);
    assert.deepEqual(query, {
      _id: notificationId,
      recipient: requesterId,
    });
  } finally {
    Notification.findOneAndUpdate = originalFindOneAndUpdate;
  }
});
