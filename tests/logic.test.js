import test from "node:test";
import assert from "node:assert/strict";
import {
  billTotal,
  dashboardTotals,
  equalSplit,
  friendBalances,
  netTransfers,
  normalizeState,
  pairwiseDebts,
  parseBackup,
  remainingAmount,
  settlementText,
  stateToJson,
  validateBillInput,
} from "../js/logic.js";

const friends = [
  { id: "sai", name: "Sai" },
  { id: "rahul", name: "Rahul" },
  { id: "amit", name: "Amit" },
];

function sampleState() {
  return normalizeState({
    friends,
    bills: [
      {
        id: "b1",
        name: "Biscuits",
        date: "2026-12-20",
        paidBy: "sai",
        splits: [
          { friendId: "sai", amount: 20, settled: true },
          { friendId: "rahul", amount: 20, settled: false },
          { friendId: "amit", amount: 20, settled: false },
        ],
      },
      {
        id: "b2",
        name: "Dinner",
        date: "2026-12-21",
        paidBy: "rahul",
        splits: [
          { friendId: "sai", amount: 150, settled: false },
          { friendId: "rahul", amount: 150, settled: true },
          { friendId: "amit", amount: 90, settled: true },
        ],
      },
    ],
  });
}

test("equal split keeps leftover paise on the first friends", () => {
  assert.deepEqual(equalSplit(100, ["a", "b", "c"]), [
    { friendId: "a", amount: 33.34 },
    { friendId: "b", amount: 33.33 },
    { friendId: "c", amount: 33.33 },
  ]);
});

test("custom bill total is the sum of typed amounts", () => {
  const state = sampleState();
  assert.equal(billTotal(state.bills.find((bill) => bill.name === "Dinner")), 390);
});

test("payer share is treated as already settled", () => {
  const state = sampleState();
  const biscuits = state.bills.find((bill) => bill.name === "Biscuits");
  assert.equal(remainingAmount(biscuits), 40);
});

test("dashboard shows who still has to give money to whom", () => {
  const state = sampleState();
  const debts = pairwiseDebts(state);
  assert.deepEqual(
    debts.map((debt) => [debt.fromId, debt.toId, debt.amount]),
    [
      ["sai", "rahul", 150],
      ["amit", "sai", 20],
      ["rahul", "sai", 20],
    ]
  );

  const transfers = netTransfers(state);
  assert.deepEqual(
    transfers.map((item) => [item.fromId, item.toId, item.amount]),
    [
      ["sai", "rahul", 130],
      ["amit", "sai", 20],
    ]
  );

  const balances = friendBalances(state);
  const sai = balances.find((item) => item.friendId === "sai");
  assert.equal(sai.owes, 130);
  assert.equal(sai.collect, 20);
  assert.equal(sai.net, -110);
});

test("equal bills paid by two friends cancel between them", () => {
  const state = normalizeState({
    friends,
    bills: [
      {
        id: "b1",
        name: "Snacks",
        date: "2026-12-20",
        paidBy: "sai",
        splits: [
          { friendId: "sai", amount: 15 },
          { friendId: "rahul", amount: 15 },
          { friendId: "amit", amount: 15 },
        ],
      },
      {
        id: "b2",
        name: "Tea",
        date: "2026-12-21",
        paidBy: "rahul",
        splits: [
          { friendId: "sai", amount: 15 },
          { friendId: "rahul", amount: 15 },
          { friendId: "amit", amount: 15 },
        ],
      },
    ],
  });

  const transfers = netTransfers(state);
  assert.deepEqual(
    transfers.map((item) => [item.fromId, item.toId, item.amount]),
    [
      ["amit", "rahul", 15],
      ["amit", "sai", 15],
    ]
  );

  const balances = friendBalances(state);
  assert.equal(balances.find((item) => item.friendId === "sai").owes, 0);
  assert.equal(balances.find((item) => item.friendId === "rahul").owes, 0);
  assert.equal(balances.find((item) => item.friendId === "amit").owes, 30);
});

test("unequal bills subtract before deciding who pays whom", () => {
  const state = normalizeState({
    friends,
    bills: [
      {
        id: "b1",
        name: "Dinner",
        date: "2026-12-20",
        paidBy: "sai",
        splits: [
          { friendId: "sai", amount: 20 },
          { friendId: "rahul", amount: 20 },
          { friendId: "amit", amount: 20 },
        ],
      },
      {
        id: "b2",
        name: "Snacks",
        date: "2026-12-21",
        paidBy: "rahul",
        splits: [
          { friendId: "sai", amount: 10 },
          { friendId: "rahul", amount: 10 },
          { friendId: "amit", amount: 10 },
        ],
      },
    ],
  });

  const transfers = netTransfers(state);
  assert.deepEqual(
    transfers.map((item) => [item.fromId, item.toId, item.amount]),
    [
      ["amit", "sai", 20],
      ["rahul", "sai", 10],
      ["amit", "rahul", 10],
    ]
  );
});

test("a third bill is not reduced by money a different friend still owes", () => {
  const state = normalizeState({
    friends: [
      { id: "atharv", name: "Atharv" },
      { id: "krishna", name: "Krishna" },
      { id: "grishm", name: "Grishm" },
    ],
    bills: [
      {
        id: "tea",
        name: "Tea",
        date: "2026-12-26",
        paidBy: "atharv",
        splits: [
          { friendId: "atharv", amount: 15 },
          { friendId: "krishna", amount: 15 },
          { friendId: "grishm", amount: 15 },
        ],
      },
      {
        id: "panipuri",
        name: "Panipuri",
        date: "2026-12-26",
        paidBy: "grishm",
        splits: [
          { friendId: "atharv", amount: 15 },
          { friendId: "krishna", amount: 15 },
          { friendId: "grishm", amount: 15 },
        ],
      },
      {
        id: "dinner",
        name: "Dinner",
        date: "2026-12-26",
        paidBy: "grishm",
        splits: [
          { friendId: "atharv", amount: 40 },
          { friendId: "krishna", amount: 40 },
          { friendId: "grishm", amount: 40 },
        ],
      },
    ],
  });

  const transfers = netTransfers(state);
  assert.deepEqual(
    transfers.map((item) => [item.fromId, item.toId, item.amount]).sort(),
    [
      ["atharv", "grishm", 40],
      ["krishna", "atharv", 15],
      ["krishna", "grishm", 55],
    ].sort()
  );

  const atharv = friendBalances(state).find((item) => item.friendId === "atharv");
  assert.equal(atharv.owes, 40);
  assert.equal(atharv.collect, 15);
  assert.equal(atharv.owesTo[0].friendId, "grishm");
  assert.equal(atharv.owesTo[0].amount, 40);
});

test("open remaining total ignores settled shares", () => {
  const totals = dashboardTotals(sampleState());
  assert.equal(totals.remaining, 190);
  assert.equal(totals.openBills, 2);
});

test("bill validation requires a name, payer, and custom amounts", () => {
  const state = normalizeState({ friends, bills: [] });
  const bad = validateBillInput(state, { name: "", date: "2026-12-26", paidBy: "", splits: [] });
  assert.equal(bad.ok, false);

  const good = validateBillInput(state, {
    name: "Dinner",
    date: "2026-12-26",
    paidBy: "sai",
    total: "200",
    splitMode: "manual",
    peopleMode: "choose",
    splits: [
      { friendId: "sai", amount: "120" },
      { friendId: "rahul", amount: "80" },
    ],
  });
  assert.equal(good.ok, true);
  assert.equal(good.value.splits[0].settled, true);
  assert.equal(good.value.splits[1].settled, false);

  const mismatch = validateBillInput(state, {
    name: "Dinner",
    date: "2026-12-26",
    paidBy: "sai",
    total: "200",
    splitMode: "manual",
    peopleMode: "choose",
    splits: [
      { friendId: "sai", amount: "120" },
      { friendId: "rahul", amount: "70" },
    ],
  });
  assert.equal(mismatch.ok, false);
});

test("settlement text lists who pays whom", () => {
  const text = settlementText(sampleState());
  assert.match(text, /Bill Split settlements/);
  assert.match(text, /Sai -> Rahul/);
  assert.match(text, /Amit ->/);
});

test("JSON backup round-trips friends and bills", () => {
  const original = sampleState();
  const parsed = parseBackup(stateToJson(original));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.friends.length, original.friends.length);
  assert.equal(parsed.state.bills.length, original.bills.length);
  assert.equal(parseBackup("{").ok, false);
  assert.equal(parseBackup(JSON.stringify({ hello: true })).ok, false);
});
