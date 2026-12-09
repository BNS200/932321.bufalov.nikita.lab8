const state = {
  contacts: [],
  query: "",
  activeLetter: "",
  selectedContact: null,
  deferredPrompt: null,
};

const els = {
  container: document.getElementById("contacts-container"),
  empty: document.getElementById("empty-state"),
  count: document.getElementById("contacts-count"),
  alphaNav: document.getElementById("alpha-nav"),
  searchInput: document.getElementById("search-input"),
  clearSearch: document.getElementById("btn-clear-search"),
  statusBadge: document.getElementById("status-badge"),
  btnInstall: document.getElementById("btn-install"),
  btnAdd: document.getElementById("btn-add"),
  dialog: document.getElementById("contact-dialog"),
  dialogTitle: document.getElementById("dialog-title"),
  form: document.getElementById("contact-form"),
  fieldId: document.getElementById("contact-id"),
  fieldName: document.getElementById("field-name"),
  fieldPhone: document.getElementById("field-phone"),
  fieldEmail: document.getElementById("field-email"),
  fieldNotes: document.getElementById("field-notes"),
  formError: document.getElementById("form-error"),
  viewDialog: document.getElementById("view-dialog"),
  viewTitle: document.getElementById("view-title"),
  viewBody: document.getElementById("view-body"),
  toast: document.getElementById("toast"),
};

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.add("hidden"), 2800);
}

function updateOnlineStatus(isOfflineResponse = false) {
  const online = navigator.onLine && !isOfflineResponse;
  els.statusBadge.textContent = online ? "Онлайн" : "Офлайн-режим";
  els.statusBadge.className = `badge ${online ? "badge-online" : "badge-offline"}`;
}

async function fetchContacts() {
  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.activeLetter) params.set("letter", state.activeLetter);

  const url = `/api/contacts${params.toString() ? "?" + params.toString() : ""}`;
  try {
    const res = await fetch(url);
    const isCachedOffline = res.headers.get("X-Offline-Cache") === "1";
    updateOnlineStatus(isCachedOffline);
    if (!res.ok) throw new Error("Ошибка загрузки списка");
    const data = await res.json();
    state.contacts = data.items || [];
    renderAlphaNav();
    renderContacts();
  } catch (err) {
    updateOnlineStatus(true);
    showToast("Нет соединения с сервером");
  }
}

function renderAlphaNav() {
  const letters = new Set();
  state.contacts.forEach((c) => {
    const first = (c.full_name || "").trim().charAt(0).toUpperCase();
    if (first) letters.add(first);
  });

  els.alphaNav.innerHTML = "";
  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = `alpha-btn ${state.activeLetter === "" ? "active" : ""}`;
  allBtn.textContent = "Все";
  allBtn.addEventListener("click", () => {
    state.activeLetter = "";
    fetchContacts();
  });
  els.alphaNav.appendChild(allBtn);

  Array.from(letters)
    .sort((a, b) => a.localeCompare(b, "ru"))
    .forEach((letter) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `alpha-btn ${state.activeLetter === letter ? "active" : ""}`;
      btn.textContent = letter;
      btn.addEventListener("click", () => {
        state.activeLetter = state.activeLetter === letter ? "" : letter;
        fetchContacts();
      });
      els.alphaNav.appendChild(btn);
    });
}

function renderContacts() {
  els.container.innerHTML = "";
  els.count.textContent = `Найдено контактов: ${state.contacts.length}`;

  if (state.contacts.length === 0) {
    els.empty.classList.remove("hidden");
    return;
  }
  els.empty.classList.add("hidden");

  const groups = new Map();
  state.contacts.forEach((c) => {
    const letter = (c.full_name || "#").trim().charAt(0).toUpperCase() || "#";
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push(c);
  });

  groups.forEach((items, letter) => {
    const section = document.createElement("section");
    section.className = "letter-section";

    const heading = document.createElement("h2");
    heading.className = "letter-heading";
    heading.textContent = letter;
    section.appendChild(heading);

    const grid = document.createElement("div");
    grid.className = "cards-grid";

    items.forEach((contact) => {
      const card = document.createElement("article");
      card.className = "contact-card";

      const main = document.createElement("div");
      main.className = "contact-main";
      main.addEventListener("click", () => openViewDialog(contact));

      const nameEl = document.createElement("h3");
      nameEl.className = "contact-name";
      nameEl.textContent = contact.full_name;
      main.appendChild(nameEl);

      const phoneEl = document.createElement("p");
      phoneEl.className = "contact-detail";
      phoneEl.textContent = `Тел: ${contact.phone}`;
      main.appendChild(phoneEl);

      if (contact.email) {
        const emailEl = document.createElement("p");
        emailEl.className = "contact-detail";
        emailEl.textContent = `Email: ${contact.email}`;
        main.appendChild(emailEl);
      }

      const actions = document.createElement("div");
      actions.className = "card-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-secondary";
      editBtn.textContent = "Изменить";
      editBtn.addEventListener("click", () => openEditDialog(contact));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger";
      delBtn.textContent = "Удалить";
      delBtn.addEventListener("click", () => handleDelete(contact.id));

      actions.append(editBtn, delBtn);
      card.append(main, actions);
      grid.appendChild(card);
    });

    section.appendChild(grid);
    els.container.appendChild(section);
  });
}

function openCreateDialog() {
  els.dialogTitle.textContent = "Новый контакт";
  els.fieldId.value = "";
  els.form.reset();
  els.formError.classList.add("hidden");
  els.dialog.showModal();
}

function openEditDialog(contact) {
  els.dialogTitle.textContent = "Редактировать контакт";
  els.fieldId.value = contact.id;
  els.fieldName.value = contact.full_name;
  els.fieldPhone.value = contact.phone;
  els.fieldEmail.value = contact.email || "";
  els.fieldNotes.value = contact.notes || "";
  els.formError.classList.add("hidden");
  els.dialog.showModal();
}

function openViewDialog(contact) {
  state.selectedContact = contact;
  els.viewTitle.textContent = contact.full_name;
  els.viewBody.innerHTML = "";

  const fields = [
    ["Телефон", contact.phone],
    ["Email", contact.email || "—"],
    ["Заметки", contact.notes || "—"],
  ];
  fields.forEach(([label, val]) => {
    const p = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${label}: `;
    p.append(strong, document.createTextNode(val));
    els.viewBody.appendChild(p);
  });

  els.viewDialog.showModal();
}

async function handleFormSubmit(e) {
  e.preventDefault();
  els.formError.classList.add("hidden");

  const id = els.fieldId.value;
  const payload = {
    full_name: els.fieldName.value.trim(),
    phone: els.fieldPhone.value.trim(),
    email: els.fieldEmail.value.trim(),
    notes: els.fieldNotes.value.trim(),
  };

  const url = id ? `/api/contacts/${id}` : "/api/contacts";
  const method = id ? "PUT" : "POST";

  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      els.formError.textContent = data.error || "Ошибка сохранения";
      els.formError.classList.remove("hidden");
      return;
    }
    els.dialog.close();
    showToast(id ? "Контакт обновлён" : "Контакт добавлен");
    await fetchContacts();
  } catch {
    els.formError.textContent = "Операция недоступна в офлайн-режиме";
    els.formError.classList.remove("hidden");
  }
}

async function handleDelete(id) {
  try {
    const res = await fetch(`/api/contacts/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json();
      showToast(data.error || "Не удалось удалить контакт");
      return;
    }
    els.viewDialog.close();
    showToast("Контакт удалён");
    await fetchContacts();
  } catch {
    showToast("Удаление недоступно без интернета");
  }
}

let searchTimer = null;
els.searchInput.addEventListener("input", (e) => {
  state.query = e.target.value.trim();
  els.clearSearch.classList.toggle("hidden", state.query === "");
  clearTimeout(searchTimer);
  searchTimer = setTimeout(fetchContacts, 220);
});

els.clearSearch.addEventListener("click", () => {
  els.searchInput.value = "";
  state.query = "";
  els.clearSearch.classList.add("hidden");
  fetchContacts();
});

els.btnAdd.addEventListener("click", openCreateDialog);
els.form.addEventListener("submit", handleFormSubmit);
document.getElementById("btn-close-dialog").addEventListener("click", () => els.dialog.close());
document.getElementById("btn-cancel-dialog").addEventListener("click", () => els.dialog.close());
document.getElementById("btn-close-view").addEventListener("click", () => els.viewDialog.close());

document.getElementById("btn-view-edit").addEventListener("click", () => {
  els.viewDialog.close();
  if (state.selectedContact) openEditDialog(state.selectedContact);
});

document.getElementById("btn-view-delete").addEventListener("click", () => {
  if (state.selectedContact) handleDelete(state.selectedContact.id);
});

window.addEventListener("online", () => {
  updateOnlineStatus(false);
  fetchContacts();
});
window.addEventListener("offline", () => updateOnlineStatus(true));

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.deferredPrompt = e;
  els.btnInstall.classList.remove("hidden");
});

els.btnInstall.addEventListener("click", async () => {
  if (!state.deferredPrompt) return;
  state.deferredPrompt.prompt();
  await state.deferredPrompt.userChoice;
  state.deferredPrompt = null;
  els.btnInstall.classList.add("hidden");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service_worker.js").catch(() => {});
  });
}

fetchContacts();
