import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDemoWalletCredit,
  getDemoWalletStorageKey,
  readDemoWallet,
} from "../src/utils/demoWallet.js";

const createStorage = function () {
  const values = new Map();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
};

test("demo credits persist per customer without affecting another customer", function () {
  const storage = createStorage();
  const initial = readDemoWallet(storage, "customer-a");
  const updated = addDemoWalletCredit(
    storage,
    "customer-a",
    initial,
    3000,
    { id: "test-transaction", createdAt: new Date().toISOString() }
  );

  assert.equal(updated.balance, 3000);
  assert.equal(readDemoWallet(storage, "customer-a").balance, 3000);
  assert.equal(readDemoWallet(storage, "customer-b").balance, 0);
  assert.deepEqual([...storage.values.keys()], [
    getDemoWalletStorageKey("customer-a"),
  ]);
});

test("demo credits reject arbitrary amounts and cap the simulated balance", function () {
  const storage = createStorage();
  const initial = {
    version: 1,
    balance: 15000,
    transactions: [],
  };
  const transaction = {
    id: "test-transaction",
    createdAt: new Date().toISOString(),
  };

  assert.throws(
    () => addDemoWalletCredit(storage, "customer-a", initial, 2500, transaction),
    /Choose PKR/
  );
  assert.throws(
    () => addDemoWalletCredit(storage, "customer-a", initial, 1000, transaction),
    /capped at PKR 15,000/
  );
  assert.equal(storage.values.size, 0);
});

test("corrupt demo wallet state is reported instead of silently reset", function () {
  const storage = createStorage();
  storage.setItem(getDemoWalletStorageKey("customer-a"), "{invalid");

  assert.throws(
    () => readDemoWallet(storage, "customer-a"),
    /Stored demo wallet data is invalid/
  );
});
