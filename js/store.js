import {
  STORAGE_KEY,
  emptyState,
  normalizeState,
  uid,
  validateBillInput,
  validateFriendName,
  friendInUse,
  compareBills,
} from "./logic.js";

function readRaw() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : emptyState();
  } catch {
    return emptyState();
  }
}

export function loadState() {
  return normalizeState(readRaw());
}

export function saveState(state) {
  const normalized = normalizeState(state);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function addFriend(state, name) {
  const error = validateFriendName(state, name);
  if (error) return { ok: false, error, state };
  const next = {
    ...state,
    friends: [
      ...state.friends,
      { id: uid("friend"), name: String(name).trim(), createdAt: new Date().toISOString() },
    ],
  };
  return { ok: true, state: saveState(next) };
}

export function renameFriend(state, friendId, name) {
  const error = validateFriendName(state, name, friendId);
  if (error) return { ok: false, error, state };
  const next = {
    ...state,
    friends: state.friends.map((friend) =>
      friend.id === friendId ? { ...friend, name: String(name).trim() } : friend
    ),
  };
  return { ok: true, state: saveState(next) };
}

export function deleteFriend(state, friendId) {
  if (friendInUse(state, friendId)) {
    return { ok: false, error: "This friend is on a bill. Delete those bills first.", state };
  }
  const next = {
    ...state,
    friends: state.friends.filter((friend) => friend.id !== friendId),
  };
  return { ok: true, state: saveState(next) };
}

export function addBill(state, input) {
  const result = validateBillInput(state, input);
  if (!result.ok) return { ok: false, errors: result.errors, state };
  const now = new Date().toISOString();
  const bill = {
    id: uid("bill"),
    ...result.value,
    createdAt: now,
    updatedAt: now,
  };
  const next = { ...state, bills: [bill, ...state.bills].sort(compareBills) };
  return { ok: true, bill, state: saveState(next) };
}

export function updateBill(state, billId, input) {
  const existing = state.bills.find((bill) => bill.id === billId);
  if (!existing) return { ok: false, errors: { form: "Bill not found." }, state };
  const result = validateBillInput(state, input);
  if (!result.ok) return { ok: false, errors: result.errors, state };
  const bill = {
    ...existing,
    ...result.value,
    updatedAt: new Date().toISOString(),
  };
  const next = {
    ...state,
    bills: state.bills.map((item) => (item.id === billId ? bill : item)).sort(compareBills),
  };
  return { ok: true, bill, state: saveState(next) };
}

export function deleteBill(state, billId) {
  const next = { ...state, bills: state.bills.filter((bill) => bill.id !== billId) };
  return { ok: true, state: saveState(next) };
}

export function setShareSettled(state, billId, friendId, settled) {
  const bill = state.bills.find((item) => item.id === billId);
  if (!bill) return { ok: false, error: "Bill not found.", state };
  if (friendId === bill.paidBy) {
    return { ok: false, error: "The person who paid is already settled.", state };
  }
  const nextBill = {
    ...bill,
    splits: bill.splits.map((split) =>
      split.friendId === friendId ? { ...split, settled: Boolean(settled) } : split
    ),
    updatedAt: new Date().toISOString(),
  };
  const next = {
    ...state,
    bills: state.bills.map((item) => (item.id === billId ? nextBill : item)),
  };
  return { ok: true, state: saveState(next) };
}

export function replaceState(raw) {
  return saveState(normalizeState(raw));
}
