export const STORAGE_KEY = "billSplitState";

export function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function todayISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function parseAmount(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? roundMoney(value) : NaN;
  }
  const cleaned = String(value ?? "")
    .trim()
    .replace(/[₹,\s]/g, "");
  if (!cleaned) return NaN;
  const amount = Number(cleaned);
  return Number.isFinite(amount) ? roundMoney(amount) : NaN;
}

export function formatMoney(value) {
  const amount = roundMoney(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(iso) {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function emptyState() {
  return { friends: [], bills: [] };
}

export function normalizeState(raw) {
  const state = emptyState();
  if (!raw || typeof raw !== "object") return state;

  const seenFriends = new Set();
  for (const friend of Array.isArray(raw.friends) ? raw.friends : []) {
    const name = String(friend?.name ?? "").trim();
    const id = String(friend?.id ?? "").trim();
    if (!id || !name || seenFriends.has(id)) continue;
    seenFriends.add(id);
    state.friends.push({
      id,
      name,
      createdAt: friend.createdAt || new Date().toISOString(),
    });
  }

  const friendIds = new Set(state.friends.map((friend) => friend.id));
  for (const bill of Array.isArray(raw.bills) ? raw.bills : []) {
    const normalized = normalizeBill(bill, friendIds);
    if (normalized) state.bills.push(normalized);
  }

  state.bills.sort(compareBills);
  return state;
}

function normalizeBill(bill, friendIds) {
  const name = String(bill?.name ?? "").trim();
  const id = String(bill?.id ?? "").trim();
  const paidBy = String(bill?.paidBy ?? "").trim();
  const date = String(bill?.date ?? "").trim();
  if (!id || !name || !paidBy || !date || !friendIds.has(paidBy)) return null;

  const splits = [];
  const seen = new Set();
  for (const split of Array.isArray(bill.splits) ? bill.splits : []) {
    const friendId = String(split?.friendId ?? "").trim();
    const amount = parseAmount(split?.amount);
    if (!friendId || !friendIds.has(friendId) || seen.has(friendId)) continue;
    if (!Number.isFinite(amount) || amount <= 0) continue;
    seen.add(friendId);
    const settled = friendId === paidBy ? true : Boolean(split.settled);
    splits.push({ friendId, amount, settled });
  }
  if (!splits.length) return null;

  return {
    id,
    name,
    date,
    paidBy,
    note: String(bill.note ?? "").trim(),
    splits,
    createdAt: bill.createdAt || new Date().toISOString(),
    updatedAt: bill.updatedAt || bill.createdAt || new Date().toISOString(),
  };
}

export function compareBills(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return String(b.createdAt).localeCompare(String(a.createdAt));
}

export function friendById(state, id) {
  return state.friends.find((friend) => friend.id === id) || null;
}

export function friendName(state, id) {
  return friendById(state, id)?.name || "Unknown";
}

export function billTotal(bill) {
  return roundMoney((bill?.splits || []).reduce((sum, split) => sum + split.amount, 0));
}

export function shareIsSettled(bill, split) {
  return split.friendId === bill.paidBy || Boolean(split.settled);
}

export function remainingShares(bill) {
  return (bill?.splits || []).filter((split) => !shareIsSettled(bill, split));
}

export function remainingAmount(bill) {
  return roundMoney(remainingShares(bill).reduce((sum, split) => sum + split.amount, 0));
}

export function billIsSettled(bill) {
  return remainingShares(bill).length === 0;
}

export function equalSplit(total, friendIds) {
  const amount = parseAmount(total);
  const ids = [...new Set(friendIds.filter(Boolean))];
  if (!Number.isFinite(amount) || amount <= 0 || !ids.length) return [];

  const paise = Math.round(amount * 100);
  const base = Math.floor(paise / ids.length);
  let leftover = paise - base * ids.length;

  return ids.map((friendId) => {
    const extra = leftover > 0 ? 1 : 0;
    leftover -= extra;
    return { friendId, amount: (base + extra) / 100 };
  });
}

export function looksLikeEqualSplit(bill) {
  if (!bill?.splits?.length) return false;
  const expected = equalSplit(
    billTotal(bill),
    bill.splits.map((split) => split.friendId)
  );
  return expected.every((item) => {
    const split = bill.splits.find((entry) => entry.friendId === item.friendId);
    return split && roundMoney(split.amount) === roundMoney(item.amount);
  });
}

export function validateFriendName(state, name, ignoreId = null) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) return "Enter a friend name.";
  if (trimmed.length > 40) return "Keep the name under 40 characters.";
  const taken = state.friends.some(
    (friend) => friend.id !== ignoreId && friend.name.toLowerCase() === trimmed.toLowerCase()
  );
  if (taken) return "That friend is already added.";
  return "";
}

export function validateBillInput(state, input) {
  const errors = {};
  const name = String(input?.name ?? "").trim();
  const date = String(input?.date ?? "").trim();
  const paidBy = String(input?.paidBy ?? "").trim();
  const total = parseAmount(input?.total);
  const splitMode = String(input?.splitMode ?? "").trim();
  const peopleMode = String(input?.peopleMode ?? "").trim();
  const splits = Array.isArray(input?.splits) ? input.splits : [];

  if (!name) errors.name = "Give this bill a name, like biscuits or dinner.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = "Pick the date this happened.";
  if (!friendById(state, paidBy)) errors.paidBy = "Choose who paid the bill.";
  if (!Number.isFinite(total) || total <= 0) errors.total = "Enter the bill amount.";
  if (splitMode !== "equal" && splitMode !== "manual") {
    errors.splitMode = "Choose split equal or split manually.";
  }
  if (peopleMode !== "every" && peopleMode !== "choose") {
    errors.peopleMode = "Choose every friend or choose friends.";
  }
  if (state.friends.length < 1) errors.form = "Add at least one friend first.";

  const cleaned = [];
  const seen = new Set();
  for (const split of splits) {
    const friendId = String(split?.friendId ?? "").trim();
    if (!friendId || seen.has(friendId)) continue;
    seen.add(friendId);
    if (!friendById(state, friendId)) {
      errors.splits = "One of the selected friends is missing.";
      continue;
    }
    const amount = parseAmount(split.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      errors.splits =
        splitMode === "equal"
          ? "Choose the friends who are splitting this bill."
          : "Enter a custom amount for every selected friend.";
      continue;
    }
    cleaned.push({
      friendId,
      amount,
      settled: friendId === paidBy ? true : Boolean(split.settled),
    });
  }

  if (!cleaned.length && !errors.splits) {
    errors.splits = "Choose who is splitting this bill and enter each amount.";
  }

  if (peopleMode === "every" && cleaned.length !== state.friends.length) {
    errors.splits = "Every friend should be included in this split.";
  }

  if (cleaned.length && Number.isFinite(total) && total > 0) {
    const sum = roundMoney(cleaned.reduce((acc, split) => acc + split.amount, 0));
    if (sum !== total) {
      errors.splits = "The friend amounts must add up to the bill amount.";
    }
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: {
      name,
      date,
      paidBy,
      note: String(input?.note ?? "").trim(),
      splits: cleaned,
    },
  };
}

export function friendInUse(state, friendId) {
  return state.bills.some(
    (bill) => bill.paidBy === friendId || bill.splits.some((split) => split.friendId === friendId)
  );
}

export function pairwiseDebts(state) {
  const map = new Map();

  for (const bill of state.bills) {
    for (const split of remainingShares(bill)) {
      if (split.friendId === bill.paidBy) continue;
      const key = `${split.friendId}->${bill.paidBy}`;
      const current = map.get(key) || {
        fromId: split.friendId,
        toId: bill.paidBy,
        amount: 0,
        items: [],
      };
      current.amount = roundMoney(current.amount + split.amount);
      current.items.push({
        billId: bill.id,
        billName: bill.name,
        date: bill.date,
        amount: split.amount,
      });
      map.set(key, current);
    }
  }

  return [...map.values()].sort((a, b) => b.amount - a.amount || a.fromId.localeCompare(b.fromId) || a.toId.localeCompare(b.toId));
}

export function netTransfers(state) {
  const debts = pairwiseDebts(state);
  const pairMap = new Map();

  for (const debt of debts) {
    const [left, right] = [debt.fromId, debt.toId].sort();
    const key = `${left}|${right}`;
    const current = pairMap.get(key) || { left, right, leftOwesRight: 0, rightOwesLeft: 0 };
    if (debt.fromId === left) current.leftOwesRight = roundMoney(current.leftOwesRight + debt.amount);
    else current.rightOwesLeft = roundMoney(current.rightOwesLeft + debt.amount);
    pairMap.set(key, current);
  }

  const transfers = [];
  for (const pair of pairMap.values()) {
    const diff = roundMoney(pair.leftOwesRight - pair.rightOwesLeft);
    if (diff > 0) transfers.push({ fromId: pair.left, toId: pair.right, amount: diff });
    if (diff < 0) transfers.push({ fromId: pair.right, toId: pair.left, amount: Math.abs(diff) });
  }

  return transfers.sort((a, b) => b.amount - a.amount);
}

export function friendBalances(state) {
  const transfers = netTransfers(state);
  return state.friends.map((friend) => {
    const owesTo = transfers
      .filter((item) => item.fromId === friend.id)
      .map((item) => ({ friendId: item.toId, amount: item.amount }));
    const collectFrom = transfers
      .filter((item) => item.toId === friend.id)
      .map((item) => ({ friendId: item.fromId, amount: item.amount }));
    const owes = roundMoney(owesTo.reduce((sum, item) => sum + item.amount, 0));
    const collect = roundMoney(collectFrom.reduce((sum, item) => sum + item.amount, 0));
    return {
      friendId: friend.id,
      name: friend.name,
      owes,
      collect,
      net: roundMoney(collect - owes),
      owesTo,
      collectFrom,
    };
  });
}

export function dashboardTotals(state) {
  const remaining = roundMoney(state.bills.reduce((sum, bill) => sum + remainingAmount(bill), 0));
  const settleNow = roundMoney(netTransfers(state).reduce((sum, item) => sum + item.amount, 0));
  const spent = roundMoney(state.bills.reduce((sum, bill) => sum + billTotal(bill), 0));
  const openBills = state.bills.filter((bill) => !billIsSettled(bill)).length;
  return {
    friends: state.friends.length,
    bills: state.bills.length,
    openBills,
    spent,
    remaining,
    settleNow,
  };
}

export function settlementText(state) {
  const transfers = netTransfers(state);
  if (!transfers.length) return "Bill Split: no debts left.";
  return [
    "Bill Split settlements",
    ...transfers.map(
      (item) => `${friendName(state, item.fromId)} -> ${friendName(state, item.toId)} ${formatMoney(item.amount)}`
    ),
  ].join("\n");
}

export function stateToJson(state) {
  const clean = normalizeState(state);
  return JSON.stringify({ version: 1, friends: clean.friends, bills: clean.bills }, null, 2);
}

export function parseBackup(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not valid JSON." };
  }
  if (!raw || typeof raw !== "object" || (!Array.isArray(raw.friends) && !Array.isArray(raw.bills))) {
    return { ok: false, error: "This file is not a Bill Split backup." };
  }
  return { ok: true, state: normalizeState(raw) };
}
