import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { getServiceById, getServices } from "../controllers/serviceController.js";
import Service from "../models/Service.js";
import { getCustomerVisibleServiceFilter } from "../utils/serviceFilters.js";

const response = function () {
  return {
    statusCode: null,
    body: null,
    headers: {},
    status: function (statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    set: function (name, value) {
      this.headers[name] = value;
      return this;
    },
    json: function (body) {
      this.body = body;
      return this;
    },
  };
};

test("public service list and detail use the same visibility filter and disable caching", async function () {
  const originalFind = Service.find;
  const originalFindOne = Service.findOne;
  const serviceId = new mongoose.Types.ObjectId().toString();
  const service = {
    _id: serviceId,
    name: "Water Tank Cleaner",
    category: "Cleaning",
    isActive: true,
    isApproved: true,
  };
  let listQuery;
  let detailQuery;

  Service.find = function (query) {
    listQuery = query;
    return {
      populate: function () {
        return this;
      },
      sort: async function () {
        return [service];
      },
    };
  };
  Service.findOne = async function (query) {
    detailQuery = query;
    return service;
  };

  try {
    const list = response();
    await getServices({ query: {} }, list);
    const detail = response();
    await getServiceById({ params: { id: serviceId } }, detail);

    assert.equal(list.statusCode, 200);
    assert.equal(detail.statusCode, 200);
    assert.deepEqual(listQuery, getCustomerVisibleServiceFilter());
    assert.deepEqual(
      { ...detailQuery, _id: undefined },
      { ...getCustomerVisibleServiceFilter(), _id: undefined }
    );
    assert.equal(list.headers["Cache-Control"], "no-store");
    assert.equal(detail.headers["Cache-Control"], "no-store");
  } finally {
    Service.find = originalFind;
    Service.findOne = originalFindOne;
  }
});

test("a service hidden from the public list is also unavailable by direct ID", async function () {
  const originalFind = Service.find;
  const originalFindOne = Service.findOne;
  const serviceId = new mongoose.Types.ObjectId().toString();
  let listQuery;
  let detailQuery;

  Service.find = function (query) {
    listQuery = query;
    return {
      populate: function () {
        return this;
      },
      sort: async function () {
        return [];
      },
    };
  };
  Service.findOne = async function (query) {
    detailQuery = query;
    return null;
  };

  try {
    const list = response();
    await getServices({ query: {} }, list);
    const detail = response();
    await getServiceById({ params: { id: serviceId } }, detail);

    assert.equal(list.body.count, 0);
    assert.equal(detail.statusCode, 404);
    assert.deepEqual(
      { ...detailQuery, _id: undefined },
      { ...listQuery, _id: undefined }
    );
  } finally {
    Service.find = originalFind;
    Service.findOne = originalFindOne;
  }
});
