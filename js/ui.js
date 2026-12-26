import {
  billIsSettled,
  billTotal,
  dashboardTotals,
  equalSplit,
  formatDate,
  formatMoney,
  friendBalances,
  friendName,
  looksLikeEqualSplit,
  netTransfers,
  remainingAmount,
  shareIsSettled,
  todayISO,
} from "./logic.js";

const NAV = [
  { id: "dashboard", label: "Dashboard", mark: "D", eyebrow: "Who owes whom" },
  { id: "bills", label: "Bills", mark: "B", eyebrow: "Food and splits" },
  { id: "friends", label: "Friends", mark: "F", eyebrow: "People in the room" },
];

export function renderNav(active) {
  return NAV.map(
    (item) =>
      `<button class="nav-btn${item.id === active ? " active" : ""}" type="button" data-view="${item.id}"><span class="nav-mark">${item.mark}</span>${item.label}</button>`
  ).join("");
}

function initials(name) {
  return String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase();
}

function avatar(name) {
  return `<span class="avatar" aria-hidden="true">${escapeHtml(initials(name))}</span>`;
}

export function pageMeta(view, friendLabel = "") {
  if (view === "person") {
    return { id: "person", label: friendLabel || "Friend", eyebrow: "Personal dashboard" };
  }
  return NAV.find((item) => item.id === view) || NAV[0];
}

export function renderDashboard(state) {
  const totals = dashboardTotals(state);
  if (!state.friends.length) {
    return emptyState("Add your room friends first", "Then you can record biscuits, dinner, and who still has to pay.", "friends", "Add friends");
  }

  const balances = friendBalances(state);
  const transfers = netTransfers(state);

  return `
    <section class="grid-3">
      <article class="stat"><span>To settle now</span><strong class="amount-owe">${formatMoney(totals.settleNow)}</strong></article>
      <article class="stat"><span>Open bills</span><strong>${totals.openBills}</strong></article>
      <article class="stat"><span>All bills</span><strong class="amount-gold">${formatMoney(totals.spent)}</strong></article>
    </section>

    <section class="card">
      <div class="section-head stack-head">
        <h2>Who has to give money</h2>
        <span class="muted">After canceling debts between two friends</span>
      </div>
      ${
        transfers.length
          ? `<div class="transfer-list">${transfers
              .map(
                (item) => `
            <div class="transfer">
              <div class="person-line">
                ${avatar(friendName(state, item.fromId))}
                <div>
                  <strong>${escapeHtml(friendName(state, item.fromId))}</strong>
                  <p class="muted">has to give ${escapeHtml(friendName(state, item.toId))}</p>
                </div>
              </div>
              <span class="amount-owe">${formatMoney(item.amount)}</span>
            </div>`
              )
              .join("")}</div>`
          : `<p class="muted">No debts left. Mutual amounts canceled out.</p>`
      }
      <div class="actions share-actions">
        <button class="btn" type="button" data-share-whatsapp>Share to WhatsApp</button>
      </div>
    </section>

    <section class="loan-grid">
      ${balances
        .map(
          (person) => `
        <article class="loan-card clickable" data-open-person="${person.friendId}">
          <div class="section-head">
            <div class="identity">
              ${avatar(person.name)}
              <h3>${escapeHtml(person.name)}</h3>
            </div>
          </div>
          <div class="stack">
            <div class="row"><span class="muted">Has to give</span><strong class="amount-owe">${formatMoney(person.owes)}</strong></div>
            <div class="row"><span class="muted">Has to collect</span><strong class="amount-get">${formatMoney(person.collect)}</strong></div>
            ${
              person.owesTo.length
                ? person.owesTo
                    .map(
                      (item) =>
                        `<div class="row give-row"><span>Give ${escapeHtml(friendName(state, item.friendId))}</span><strong class="amount-owe">${formatMoney(item.amount)}</strong></div>`
                    )
                    .join("")
                : `<p class="muted">Does not have to give anyone money.</p>`
            }
          </div>
        </article>`
        )
        .join("")}
    </section>
  `;
}

export function renderBills(state) {
  if (!state.friends.length) {
    return emptyState("Add friends before bills", "A bill needs a payer and the friends who are splitting it.", "friends", "Add friends");
  }
  if (!state.bills.length) {
    return emptyState("No bills yet", "Add biscuits, dinner, or any other food bill with a custom split.", "add-bill", "Add bill");
  }

  return `
    <section class="cards">
      ${state.bills.map((bill) => renderBillCard(state, bill)).join("")}
    </section>
  `;
}

function renderBillCard(state, bill) {
  const remaining = remainingAmount(bill);
  const settled = billIsSettled(bill);
  return `
    <article class="bill">
      <div class="bill-top">
        <div>
          <div class="bill-name">${escapeHtml(bill.name)}</div>
          <p class="muted">${formatDate(bill.date)} · Paid by ${escapeHtml(friendName(state, bill.paidBy))}</p>
        </div>
        <span class="status ${settled ? "done" : "open"}">${settled ? "Settled" : `${formatMoney(remaining)} remain`}</span>
      </div>
      <div class="row">
        <span class="muted">Total</span>
        <strong class="amount-gold">${formatMoney(billTotal(bill))}</strong>
      </div>
      <div class="share-list">
        ${bill.splits
          .map((split) => {
            const done = shareIsSettled(bill, split);
            const isPayer = split.friendId === bill.paidBy;
            return `
              <div class="share-row">
                <div class="person-line">
                  ${avatar(friendName(state, split.friendId))}
                  <div>
                    <strong>${escapeHtml(friendName(state, split.friendId))}</strong>
                    <p class="muted">${isPayer ? "Paid the bill" : done ? "Share paid" : "Still remaining"}</p>
                  </div>
                </div>
                <div class="actions">
                  <strong>${formatMoney(split.amount)}</strong>
                  ${
                    isPayer
                      ? `<span class="status done">Paid</span>`
                      : `<button class="btn-ghost" type="button" data-settle="${bill.id}" data-friend="${split.friendId}" data-settled="${done ? "0" : "1"}">${done ? "Undo" : "Mark paid"}</button>`
                  }
                </div>
              </div>`;
          })
          .join("")}
      </div>
      ${bill.note ? `<p class="muted">${escapeHtml(bill.note)}</p>` : ""}
      <div class="actions">
        <button class="btn-ghost" type="button" data-edit-bill="${bill.id}">Edit</button>
        <button class="btn-danger" type="button" data-delete-bill="${bill.id}">Delete</button>
      </div>
    </article>
  `;
}

export function renderFriends(state) {
  const balances = new Map(friendBalances(state).map((person) => [person.friendId, person]));
  return `
    <section class="card">
      <div class="section-head">
        <h2>Add a friend</h2>
      </div>
      <form id="friendForm" class="form">
        <label>Name
          <input name="name" maxlength="40" placeholder="Friend name" autocomplete="off">
        </label>
        <p class="error" id="friendError"></p>
        <button class="btn" type="submit">Add friend</button>
      </form>
    </section>
    ${
      state.friends.length
        ? `<section class="friend-grid">${state.friends
            .map((friend) => {
              const person = balances.get(friend.id);
              return `
          <article class="friend-card">
            <div class="section-head">
              <div class="identity">
                ${avatar(friend.name)}
                <h3>${escapeHtml(friend.name)}</h3>
              </div>
            </div>
            <div class="stack">
              <div class="row"><span class="muted">Debt</span><strong class="amount-owe">${formatMoney(person.owes)}</strong></div>
              <div class="row"><span class="muted">Owed to them</span><strong class="amount-get">${formatMoney(person.collect)}</strong></div>
            </div>
            <div class="actions">
              <button class="btn" type="button" data-open-person="${friend.id}">Dashboard</button>
              <button class="btn-ghost" type="button" data-rename-friend="${friend.id}">Rename</button>
              <button class="btn-danger" type="button" data-delete-friend="${friend.id}">Delete</button>
            </div>
          </article>`;
            })
            .join("")}</section>`
        : emptyState("No friends yet", "Add the people who share snacks and dinner with you.", null, null)
    }
    <section class="card">
      <div class="section-head stack-head">
        <h2>Backup</h2>
        <span class="muted">Records stay in this browser. Export a JSON file if you want a copy.</span>
      </div>
      <div class="actions share-actions">
        <button class="btn" type="button" data-export-backup>Export backup</button>
        <button class="btn-ghost" type="button" data-import-backup>Import backup</button>
        <input id="backupFile" type="file" accept="application/json,.json" hidden>
      </div>
    </section>
  `;
}

export function renderPerson(state, friendId) {
  const friend = state.friends.find((item) => item.id === friendId);
  if (!friend) {
    return emptyState("Friend not found", "Go back and pick another friend.", "friends", "Back to friends");
  }

  const person = friendBalances(state).find((item) => item.friendId === friendId);
  const relatedBills = state.bills.filter(
    (bill) => bill.paidBy === friendId || bill.splits.some((split) => split.friendId === friendId)
  );

  return `
    <section class="person-switch">
      <button class="btn-ghost" type="button" data-view="friends">Back to friends</button>
      <div class="chip-row">
        ${state.friends
          .map(
            (item) =>
              `<button class="chip${item.id === friendId ? " active" : ""}" type="button" data-open-person="${item.id}">${avatar(item.name)}${escapeHtml(item.name)}</button>`
          )
          .join("")}
      </div>
    </section>

    <section class="grid-2">
      <article class="stat"><span>Has to give</span><strong class="amount-owe">${formatMoney(person.owes)}</strong></article>
      <article class="stat"><span>Owed to them</span><strong class="amount-get">${formatMoney(person.collect)}</strong></article>
    </section>

    <section class="grid-2">
      <article class="card">
        <div class="section-head"><h2>Has to give</h2></div>
        ${
          person.owesTo.length
            ? `<div class="stack">${person.owesTo
                .map(
                  (item) => `
              <div class="transfer">
                <div class="person-line">
                  ${avatar(friendName(state, item.friendId))}
                  <div>
                    <strong>${escapeHtml(friendName(state, item.friendId))}</strong>
                    <p class="muted">After canceling what they owe each other</p>
                  </div>
                </div>
                <span class="amount-owe">${formatMoney(item.amount)}</span>
              </div>`
                )
                .join("")}</div>`
            : `<p class="muted">No debt right now.</p>`
        }
      </article>
      <article class="card">
        <div class="section-head"><h2>Owed to them</h2></div>
        ${
          person.collectFrom.length
            ? `<div class="stack">${person.collectFrom
                .map(
                  (item) => `
              <div class="transfer">
                <div class="person-line">
                  ${avatar(friendName(state, item.friendId))}
                  <div>
                    <strong>${escapeHtml(friendName(state, item.friendId))}</strong>
                    <p class="muted">After canceling what they owe each other</p>
                  </div>
                </div>
                <span class="amount-get">${formatMoney(item.amount)}</span>
              </div>`
                )
                .join("")}</div>`
            : `<p class="muted">Nobody has to pay them right now.</p>`
        }
      </article>
    </section>

    <section class="card">
      <div class="section-head"><h2>Their bills</h2></div>
      ${
        relatedBills.length
          ? `<div class="stack">${relatedBills
              .map((bill) => {
                const split = bill.splits.find((item) => item.friendId === friendId);
                const paid = bill.paidBy === friendId;
                const remaining = split ? !shareIsSettled(bill, split) : false;
                return `
                  <div class="transfer">
                    <div>
                      <strong>${escapeHtml(bill.name)}</strong>
                      <p class="muted">${formatDate(bill.date)} · ${paid ? "Paid this bill" : `Paid by ${escapeHtml(friendName(state, bill.paidBy))}`}</p>
                    </div>
                    <div class="person-bill-meta">
                      <strong>${split ? formatMoney(split.amount) : formatMoney(billTotal(bill))}</strong>
                      <span class="status ${remaining ? "open" : "done"}">${paid ? "Paid this bill" : remaining ? "Still remaining" : "Share paid"}</span>
                    </div>
                  </div>`;
              })
              .join("")}</div>`
          : `<p class="muted">No bills for this friend yet.</p>`
      }
    </section>
  `;
}

export function billFormModal(state, bill = null) {
  const selected = new Map((bill?.splits || []).map((split) => [split.friendId, split]));
  const total = bill ? billTotal(bill) : "";
  const splitMode = bill ? (looksLikeEqualSplit(bill) ? "equal" : "manual") : "";
  const peopleMode = bill
    ? bill.splits.length === state.friends.length
      ? "every"
      : "choose"
    : "";
  const showModes = Boolean(bill);
  const showPeople = Boolean(bill);
  return `
    <div class="modal-backdrop" data-close-modal>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="billFormTitle">
        <div class="section-head">
          <h2 id="billFormTitle">${bill ? "Edit bill" : "Add bill"}</h2>
          <button class="icon-btn" type="button" data-close-modal>Close</button>
        </div>
        <form id="billForm" class="form" data-bill-id="${bill?.id || ""}">
          <label>Food or bill name
            <input name="name" maxlength="60" value="${escapeAttr(bill?.name || "")}" placeholder="Biscuits, dinner, tea...">
          </label>
          <p class="error" data-error="name"></p>
          <div class="grid-2">
            <label>Date
              <input name="date" type="date" value="${escapeAttr(bill?.date || todayISO())}">
            </label>
            <label>Who paid
              <select name="paidBy">
                <option value="">Select friend</option>
                ${state.friends
                  .map(
                    (friend) =>
                      `<option value="${friend.id}" ${bill?.paidBy === friend.id ? "selected" : ""}>${escapeHtml(friend.name)}</option>`
                  )
                  .join("")}
              </select>
            </label>
          </div>
          <p class="error" data-error="date"></p>
          <p class="error" data-error="paidBy"></p>
          <label>Amount
            <input name="total" type="number" min="0" step="0.01" value="${escapeAttr(total)}" placeholder="Enter bill amount">
          </label>
          <p class="error" data-error="total"></p>
          <div id="splitModeBlock" class="stack"${showModes ? "" : " hidden"}>
            <p class="muted">How should this amount be split?</p>
            <div class="mode-toggle">
              <button class="mode-btn${splitMode === "equal" ? " active" : ""}" type="button" data-split-mode="equal">Split equal</button>
              <button class="mode-btn${splitMode === "manual" ? " active" : ""}" type="button" data-split-mode="manual">Split manually</button>
            </div>
            <input type="hidden" name="splitMode" value="${escapeAttr(splitMode)}">
            <p class="error" data-error="splitMode"></p>
          </div>
          <div id="peopleModeBlock" class="stack"${showModes ? "" : " hidden"}>
            <p class="muted">Who is sharing this bill?</p>
            <div class="mode-toggle">
              <button class="mode-btn${peopleMode === "every" ? " active" : ""}" type="button" data-people-mode="every">Every friend</button>
              <button class="mode-btn${peopleMode === "choose" ? " active" : ""}" type="button" data-people-mode="choose">Choose friends</button>
            </div>
            <input type="hidden" name="peopleMode" value="${escapeAttr(peopleMode)}">
            <p class="error" data-error="peopleMode"></p>
          </div>
          <div id="splitPeopleBlock" class="stack"${showPeople ? "" : " hidden"}>
            <p class="muted" id="splitPeopleHint">${splitMode === "equal" ? "The amount will be split equally." : "Type each person's amount."}</p>
            <div class="friend-picks">
              ${state.friends
                .map((friend) => {
                  const split = selected.get(friend.id);
                  const checked = peopleMode === "every" || Boolean(split);
                  return `
                    <div class="pick">
                      <input type="checkbox" name="friend" value="${friend.id}" ${checked ? "checked" : ""} aria-label="${escapeAttr(friend.name)}" ${peopleMode === "every" ? "disabled" : ""}>
                      <span>${escapeHtml(friend.name)}</span>
                      <input type="number" min="0" step="0.01" name="amount-${friend.id}" value="${split ? split.amount : ""}" placeholder="Amount" aria-label="${escapeAttr(friend.name)} amount" ${splitMode === "equal" ? "readonly" : ""}>
                    </div>`;
                })
                .join("")}
            </div>
            <p class="hint" id="splitSumHint"></p>
            <p class="error" data-error="splits"></p>
          </div>
          <label>Note
            <textarea name="note" maxlength="160" placeholder="Optional">${escapeHtml(bill?.note || "")}</textarea>
          </label>
          <p class="error" data-error="form"></p>
          <button class="btn" type="submit">${bill ? "Save bill" : "Save bill"}</button>
        </form>
      </div>
    </div>
  `;
}

export function syncBillForm(form) {
  const totalInput = form.querySelector('[name="total"]');
  const modeBlock = form.querySelector("#splitModeBlock");
  const peopleModeBlock = form.querySelector("#peopleModeBlock");
  const peopleBlock = form.querySelector("#splitPeopleBlock");
  const modeInput = form.querySelector('[name="splitMode"]');
  const peopleModeInput = form.querySelector('[name="peopleMode"]');
  const hint = form.querySelector("#splitPeopleHint");
  const sumHint = form.querySelector("#splitSumHint");
  const total = Number(totalInput?.value);
  const hasAmount = Number.isFinite(total) && total > 0;
  const hasSplitMode = modeInput?.value === "equal" || modeInput?.value === "manual";
  const peopleMode = peopleModeInput?.value || "";

  if (modeBlock) modeBlock.hidden = !hasAmount;
  if (!hasAmount && modeInput) modeInput.value = "";
  form.querySelectorAll("[data-split-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.splitMode === modeInput?.value);
  });

  if (peopleModeBlock) peopleModeBlock.hidden = !(hasAmount && hasSplitMode);
  if ((!hasAmount || !hasSplitMode) && peopleModeInput) peopleModeInput.value = "";
  form.querySelectorAll("[data-people-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.peopleMode === peopleModeInput?.value);
  });

  const showPeople = hasAmount && hasSplitMode && (peopleModeInput?.value === "every" || peopleModeInput?.value === "choose");
  if (peopleBlock) peopleBlock.hidden = !showPeople;
  if (hint) {
    if (peopleModeInput?.value === "every") {
      hint.textContent =
        modeInput?.value === "equal"
          ? "Every friend is included. The amount is split equally."
          : "Every friend is included. Type each person's amount.";
    } else {
      hint.textContent =
        modeInput?.value === "equal"
          ? "Choose friends. The amount will be split equally."
          : "Choose friends and type each person's amount.";
    }
  }

  form.querySelectorAll('input[name="friend"]').forEach((checkbox) => {
    if (peopleModeInput?.value === "every") {
      checkbox.checked = true;
      checkbox.disabled = true;
    } else {
      checkbox.disabled = false;
    }
  });

  const selected = selectedFriendIds(form);
  if (modeInput?.value === "equal" && hasAmount) {
    const splits = equalSplit(total, selected);
    const amounts = new Map(splits.map((split) => [split.friendId, split.amount]));
    form.querySelectorAll('input[name="friend"]').forEach((checkbox) => {
      const input = form.querySelector(`[name="amount-${checkbox.value}"]`);
      if (!input) return;
      input.readOnly = true;
      input.value = checkbox.checked ? amounts.get(checkbox.value) ?? "" : "";
    });
  } else {
    form.querySelectorAll('input[name^="amount-"]').forEach((input) => {
      input.readOnly = false;
    });
  }

  if (sumHint && showPeople) {
    const sum = selected.reduce((acc, friendId) => {
      const value = Number(form.querySelector(`[name="amount-${friendId}"]`)?.value);
      return acc + (Number.isFinite(value) ? value : 0);
    }, 0);
    sumHint.textContent = selected.length
      ? `Selected total: ₹${sum.toFixed(sum % 1 ? 2 : 0)} of ₹${total}`
      : "Select the friends who are sharing this bill.";
  }
}

export function renameModal(friend) {
  return `
    <div class="modal-backdrop" data-close-modal>
      <div class="modal" role="dialog" aria-modal="true">
        <div class="section-head">
          <h2>Rename friend</h2>
          <button class="icon-btn" type="button" data-close-modal>Close</button>
        </div>
        <form id="renameForm" class="form" data-friend-id="${friend.id}">
          <label>Name
            <input name="name" maxlength="40" value="${escapeAttr(friend.name)}">
          </label>
          <p class="error" id="renameError"></p>
          <button class="btn" type="submit">Save name</button>
        </form>
      </div>
    </div>
  `;
}

export function toast(message) {
  return `<div class="toast">${escapeHtml(message)}</div>`;
}

export function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function emptyState(title, text, action, actionLabel) {
  return `
    <section class="empty">
      <h2>${title}</h2>
      <p>${text}</p>
      ${action ? `<button class="btn" type="button" data-empty-action="${action}">${actionLabel}</button>` : ""}
    </section>
  `;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("'", "&#39;");
}

export function readBillForm(form) {
  const data = new FormData(form);
  const splits = [...form.querySelectorAll('input[name="friend"]:checked')].map((checkbox) => ({
    friendId: checkbox.value,
    amount: form.querySelector(`[name="amount-${checkbox.value}"]`)?.value,
    settled: false,
  }));
  return {
    name: data.get("name"),
    date: data.get("date"),
    paidBy: data.get("paidBy"),
    total: data.get("total"),
    splitMode: data.get("splitMode"),
    note: data.get("note"),
    peopleMode: data.get("peopleMode"),
    splits,
  };
}

export function selectedFriendIds(form) {
  return [...form.querySelectorAll('input[name="friend"]:checked')].map((input) => input.value);
}

