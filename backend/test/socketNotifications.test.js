import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import jwt from "jsonwebtoken";
import { io as createClient } from "socket.io-client";
import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import { createNotification } from "../utils/createNotification.js";
import { initializeSocket } from "../sockets/socket.js";

test("authenticated customer, provider, and admin sockets receive persisted notifications and reconnect", async function () {
  const originalSecret = process.env.JWT_SECRET;
  const originalFindById = User.findById;
  const originalNotificationCreate = Notification.create;
  const secret = "local-socket-test-secret";
  process.env.JWT_SECRET = secret;

  const users = [
    { _id: new mongoose.Types.ObjectId(), role: "customer", isActive: true },
    { _id: new mongoose.Types.ObjectId(), role: "provider", isActive: true },
    { _id: new mongoose.Types.ObjectId(), role: "admin", isActive: true },
  ];
  const persisted = [];
  const server = createServer();
  const socketServer = initializeSocket(server);
  const clients = [];

  User.findById = function (id) {
    return {
      select: async function () {
        return users.find((user) => user._id.toString() === id.toString());
      },
    };
  };
  Notification.create = async function (notification) {
    const stored = {
      ...notification,
      _id: new mongoose.Types.ObjectId(),
      isRead: false,
      createdAt: new Date(),
    };
    persisted.push(stored);
    return stored;
  };

  try {
    await new Promise(function (resolve, reject) {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    const url = `http://127.0.0.1:${address.port}`;

    for (const user of users) {
      const client = createClient(url, {
        auth: {
          token: jwt.sign(
            { id: user._id.toString(), role: user.role },
            secret,
            { expiresIn: "1m" }
          ),
        },
        reconnectionDelay: 50,
        reconnectionDelayMax: 100,
        timeout: 2000,
        autoConnect: false,
      });
      clients.push(client);
      await new Promise(function (resolve, reject) {
        client.once("connect", resolve);
        client.once("connect_error", reject);
        client.connect();
      });
    }

    for (const [index, user] of users.entries()) {
      const event = new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("Timed out waiting for notification event")),
          3000
        );
        clients[index].once("notification:new", (notification) => {
          clearTimeout(timer);
          resolve(notification);
        });
      });
      const saved = await createNotification({
        recipient: user._id,
        title: `${user.role} update`,
        message: "Socket integration test",
        type: "system",
      });
      const received = await event;

      assert.equal(saved._id.toString(), received._id.toString());
      assert.equal(received.recipient.toString(), user._id.toString());
    }
    assert.equal(persisted.length, 3);

    const reconnect = new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Socket client did not reconnect")),
        5000
      );
      clients[0].once("connect", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    clients[0].io.engine.close();
    await reconnect;

    const afterReconnect = new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Notification missing after reconnect")),
        3000
      );
      clients[0].once("notification:new", (notification) => {
        clearTimeout(timer);
        resolve(notification);
      });
    });
    await createNotification({
      recipient: users[0]._id,
      title: "Reconnected",
      message: "Second event delivered",
      type: "system",
    });
    assert.equal((await afterReconnect).title, "Reconnected");
    assert.equal(persisted.length, 4);
  } finally {
    clients.forEach((client) => client.disconnect());
    await new Promise((resolve) => socketServer.close(resolve));
    User.findById = originalFindById;
    Notification.create = originalNotificationCreate;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  }
});
