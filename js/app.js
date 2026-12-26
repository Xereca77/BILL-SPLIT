import { friendById, parseBackup, settlementText, stateToJson } from "./logic.js";
import {
  addBill,
  addFriend,
  deleteBill,
  deleteFriend,
  loadState,
  renameFriend,
  replaceState,
  setShareSettled,
  updateBill,
} from "./store.js";
import {
  billFormModal,
  downloadFile,
  pageMeta,
  readBillForm,
  renameModal,
  renderBills,
  renderFriends,
  renderDashboard,
  renderNav,
  renderPerson,
  syncBillForm,
  toast,
} from "./ui.js";

const state = {
  data: loadState(),
  view: "dashboard",
  personId: null,
};

const viewEl = document.getElementById("view");
const sideNav = document.getElementById("sideNav");
const bottomNav = document.getElementById("bottomNav");
const pageTitle = document.getElementById("pageTitle");
const pageEyebrow = document.getElementById("pageEyebrow");
const modalRoot = document.getElementById("modalRoot");
const toastRoot = document.getElementById("toastRoot");

function render() {
  const person = state.data.friends.find((friend) => friend.id === state.personId);
  const meta = pageMeta(state.view, person?.name);
  pageTitle.textContent = meta.label;
  pageEyebrow.textContent = meta.eyebrow;
  const navView = state.view === "person" ? "friends" : state.view;
  sideNav.innerHTML = renderNav(navView);
  bottomNav.innerHTML = renderNav(navView);

  if (state.view === "bills") viewEl.innerHTML = renderBills(state.data);
  else if (state.view === "friends") viewEl.innerHTML = renderFriends(state.data);
  else if (state.view === "person") viewEl.innerHTML = renderPerson(state.data, state.personId);
  else viewEl.innerHTML = renderDashboard(state.data);
}

function openPerson(friendId) {
  state.personId = friendId;
  state.view = "person";
  render();
}

function showToast(message) {
  toastRoot.innerHTML = toast(message);
  setTimeout(() => {
    toastRoot.innerHTML = "";
  }, 2200);
}

function closeModal() {
  modalRoot.innerHTML = "";
}

function openBillForm(bill = null) {
  if (!state.data.friends.length) {
    state.view = "friends";
    render();
    showToast("Add friends first.");
    return;
  }
  modalRoot.innerHTML = billFormModal(state.data, bill);
  const form = document.getElementById("billForm");
  if (form) syncBillForm(form);
}

function fillErrors(errors = {}) {
  modalRoot.querySelectorAll("[data-error]").forEach((node) => {
    node.textContent = errors[node.dataset.error] || "";
  });
}

document.getElementById("quickAddButton").addEventListener("click", () => openBillForm());

document.body.addEventListener("click", (event) => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    state.view = viewButton.dataset.view;
    if (state.view !== "person") state.personId = null;
    render();
    return;
  }

  const personButton = event.target.closest("[data-open-person]");
  if (personButton) {
    openPerson(personButton.dataset.openPerson);
    return;
  }

  const emptyAction = event.target.closest("[data-empty-action]");
  if (emptyAction) {
    if (emptyAction.dataset.emptyAction === "add-bill") openBillForm();
    else {
      state.view = emptyAction.dataset.emptyAction;
      render();
    }
    return;
  }

  if (event.target.closest("[data-close-modal]") && !event.target.closest(".modal")) {
    closeModal();
    return;
  }
  if (event.target.matches("[data-close-modal]")) {
    closeModal();
    return;
  }

  const settle = event.target.closest("[data-settle]");
  if (settle) {
    const result = setShareSettled(
      state.data,
      settle.dataset.settle,
      settle.dataset.friend,
      settle.dataset.settled === "1"
    );
    if (!result.ok) return showToast(result.error);
    state.data = result.state;
    render();
    showToast(settle.dataset.settled === "1" ? "Share marked paid." : "Share marked remaining.");
    return;
  }

  const editBill = event.target.closest("[data-edit-bill]");
  if (editBill) {
    const bill = state.data.bills.find((item) => item.id === editBill.dataset.editBill);
    if (bill) openBillForm(bill);
    return;
  }

  const removeBill = event.target.closest("[data-delete-bill]");
  if (removeBill) {
    if (!confirm("Delete this bill?")) return;
    state.data = deleteBill(state.data, removeBill.dataset.deleteBill).state;
    render();
    showToast("Bill deleted.");
    return;
  }

  const rename = event.target.closest("[data-rename-friend]");
  if (rename) {
    const friend = friendById(state.data, rename.dataset.renameFriend);
    if (friend) modalRoot.innerHTML = renameModal(friend);
    return;
  }

  const removeFriend = event.target.closest("[data-delete-friend]");
  if (removeFriend) {
    if (!confirm("Delete this friend?")) return;
    const result = deleteFriend(state.data, removeFriend.dataset.deleteFriend);
    if (!result.ok) return showToast(result.error);
    state.data = result.state;
    if (state.personId === removeFriend.dataset.deleteFriend) {
      state.personId = null;
      state.view = "friends";
    }
    render();
    showToast("Friend deleted.");
    return;
  }

  if (event.target.closest("[data-share-whatsapp]")) {
    shareSettlements();
    return;
  }

  if (event.target.closest("[data-export-backup]")) {
    downloadFile("bill-split-backup.json", stateToJson(state.data), "application/json");
    showToast("Backup downloaded.");
    return;
  }

  if (event.target.closest("[data-import-backup]")) {
    document.getElementById("backupFile")?.click();
  }
});

document.body.addEventListener("change", async (event) => {
  if (event.target.id !== "backupFile") return;
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  const parsed = parseBackup(await file.text());
  if (!parsed.ok) {
    showToast(parsed.error);
    return;
  }
  if (!confirm("Import this backup? It replaces the records saved in this browser.")) return;
  state.data = replaceState(parsed.state);
  state.personId = null;
  render();
  showToast("Backup imported.");
});

async function shareSettlements() {
  const text = settlementText(state.data);
  try {
    await navigator.clipboard.writeText(text);
    showToast("Settlement text copied.");
  } catch {
    showToast("Could not copy automatically. WhatsApp will still open.");
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

document.body.addEventListener("submit", (event) => {
  if (event.target.id === "friendForm") {
    event.preventDefault();
    const result = addFriend(state.data, event.target.name.value);
    const errorEl = document.getElementById("friendError");
    if (!result.ok) {
      errorEl.textContent = result.error;
      return;
    }
    state.data = result.state;
    event.target.reset();
    render();
    showToast("Friend added.");
    return;
  }

  if (event.target.id === "renameForm") {
    event.preventDefault();
    const result = renameFriend(state.data, event.target.dataset.friendId, event.target.name.value);
    if (!result.ok) {
      document.getElementById("renameError").textContent = result.error;
      return;
    }
    state.data = result.state;
    closeModal();
    render();
    showToast("Friend renamed.");
    return;
  }

  if (event.target.id === "billForm") {
    event.preventDefault();
    syncBillForm(event.target);
    const input = readBillForm(event.target);
    const billId = event.target.dataset.billId;
    if (billId) {
      const existing = state.data.bills.find((bill) => bill.id === billId);
      input.splits = input.splits.map((split) => {
        const previous = existing?.splits.find((item) => item.friendId === split.friendId);
        return { ...split, settled: previous ? previous.settled : false };
      });
    }
    const result = billId ? updateBill(state.data, billId, input) : addBill(state.data, input);
    if (!result.ok) {
      fillErrors(result.errors);
      return;
    }
    state.data = result.state;
    closeModal();
    state.view = "bills";
    render();
    showToast(billId ? "Bill updated." : "Bill saved.");
  }
});

document.body.addEventListener("click", (event) => {
  const form = document.getElementById("billForm");
  if (!form) return;

  const modeButton = event.target.closest("[data-split-mode]");
  if (modeButton) {
    form.splitMode.value = modeButton.dataset.splitMode;
    syncBillForm(form);
    return;
  }

  const peopleButton = event.target.closest("[data-people-mode]");
  if (peopleButton) {
    form.peopleMode.value = peopleButton.dataset.peopleMode;
    syncBillForm(form);
  }
});

document.body.addEventListener("input", (event) => {
  const form = event.target.closest("#billForm");
  if (form) syncBillForm(form);
});

document.body.addEventListener("change", (event) => {
  const form = event.target.closest("#billForm");
  if (form) syncBillForm(form);
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

render();
