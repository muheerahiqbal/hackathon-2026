export const DEMO_CREDIT_AMOUNTS = Object.freeze([1000, 3000, 5000]);
export const DEMO_WALLET_BALANCE_LIMIT = 15000;

const maximumTransactions = 20;

export const getDemoWalletStorageKey = function (userId) {
  if (typeof userId !== "string" || !userId.trim()) {
    throw new Error("A signed-in customer is required for demo credits");
  }

  return `sahulat-demo-wallet-v1:${userId}`;
};

export const readDemoWallet = function (storage, userId) {
  const serialized = storage.getItem(getDemoWalletStorageKey(userId));
  if (serialized === null) {
    return { version: 1, balance: 0, transactions: [] };
  }

  let state;
  try {
    state = JSON.parse(serialized);
  } catch {
    throw new Error("Stored demo wallet data is invalid");
  }

  if (
    state?.version !== 1 ||
    !Number.isSafeInteger(state.balance) ||
    state.balance < 0 ||
    state.balance > DEMO_WALLET_BALANCE_LIMIT ||
    !Array.isArray(state.transactions) ||
    state.transactions.length > maximumTransactions ||
    state.transactions.some(
      (transaction) =>
        !transaction ||
        typeof transaction.id !== "string" ||
        !DEMO_CREDIT_AMOUNTS.includes(transaction.amount) ||
        Number.isNaN(Date.parse(transaction.createdAt))
    )
  ) {
    throw new Error("Stored demo wallet data is invalid");
  }

  return state;
};

export const addDemoWalletCredit = function (
  storage,
  userId,
  state,
  amount,
  transaction
) {
  if (!DEMO_CREDIT_AMOUNTS.includes(amount)) {
    throw new Error("Choose PKR 1,000, PKR 3,000, or PKR 5,000");
  }
  if (
    !state ||
    !Number.isSafeInteger(state.balance) ||
    state.balance < 0 ||
    state.balance + amount > DEMO_WALLET_BALANCE_LIMIT
  ) {
    throw new Error("The browser demo wallet is capped at PKR 15,000");
  }
  if (
    typeof transaction?.id !== "string" ||
    Number.isNaN(Date.parse(transaction.createdAt))
  ) {
    throw new Error("A valid demo transaction record is required");
  }

  const nextState = {
    version: 1,
    balance: state.balance + amount,
    transactions: [
      { id: transaction.id, amount, createdAt: transaction.createdAt },
      ...state.transactions,
    ].slice(0, maximumTransactions),
  };
  storage.setItem(
    getDemoWalletStorageKey(userId),
    JSON.stringify(nextState)
  );
  return nextState;
};
