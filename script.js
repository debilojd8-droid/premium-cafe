/* MIEL — local interactions. No API requests, analytics or external packages. */
"use strict";

const STORAGE_KEY = "miel-demo-booking-v1";
const ALLOWED_TIMES = Array.from({ length: 12 }, (_, i) => String(i + 9).padStart(2, "0") + ":00");

// Pure helpers are shared with the Node.js tests.
function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")].join("-");
}
function parseDateTime(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !ALLOWED_TIMES.includes(time)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const result = new Date(year, month - 1, day, hour, minute);
  return localDate(result) === date && result.getHours() === hour ? result : null;
}
function validateBooking(booking, now = new Date()) {
  if (!booking || typeof booking.date !== "string" || typeof booking.time !== "string") return "Выберите дату и время.";
  const slot = parseDateTime(booking.date, booking.time);
  if (!slot) return "Выберите корректную дату и время из списка.";
  if (slot <= now) return "Выбранное время уже прошло. Укажите будущую дату или время.";
  if (!Number.isInteger(booking.guests) || booking.guests < 1 || booking.guests > 6) return "Укажите от 1 до 6 гостей.";
  if (typeof booking.note !== "string" || booking.note.length > 300) return "Пожелания должны содержать не более 300 символов.";
  return "";
}
function pluralGuests(n) {
  return n === 1 ? "1 гость" : n <= 4 ? n + " гостя" : n + " гостей";
}
function pluralPositions(n) {
  if (n % 100 >= 11 && n % 100 <= 14) return n + " позиций";
  if (n % 10 === 1) return n + " позиция";
  if (n % 10 >= 2 && n % 10 <= 4) return n + " позиции";
  return n + " позиций";
}
function summary(booking) {
  const date = parseDateTime(booking.date, booking.time);
  return date ? new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(date)
    + " · " + booking.time + " · " + pluralGuests(booking.guests) : "";
}
function safeRead(storage) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    return validateBooking(saved) === "" ? saved : null;
  } catch { return null; }
}
function safeSave(storage, booking) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(booking)); return true; }
  catch { return false; }
}
function safeClear(storage) {
  try { storage.removeItem(STORAGE_KEY); return true; }
  catch { return false; }
}

function init() {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  document.documentElement.classList.add("js");
  $("#year").textContent = new Date().getFullYear();

  // Mobile navigation: click, selection and Escape all close the panel.
  const toggle = $(".nav-toggle");
  const nav = $("#site-nav");
  const setNav = (open) => {
    nav.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
  };
  toggle.addEventListener("click", () => setNav(toggle.getAttribute("aria-expanded") !== "true"));
  nav.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setNav(false)));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
      setNav(false); toggle.focus();
    }
  });
  window.matchMedia("(min-width: 971px)").addEventListener("change", () => setNav(false));

  // Menu filters and search work together, with optional URL preselection.
  const items = $$(".menu-item");
  const filters = $$(".filter");
  if (items.length && filters.length) {
    let category = "all";
    const search = $("#dish-search");
    const applyFilter = () => {
      const query = (search?.value || "").trim().toLocaleLowerCase("ru-RU");
      filters.forEach(button => {
        const selected = button.dataset.filter === category;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
      let count = 0;
      items.forEach(item => {
        const matches = (category === "all" || item.dataset.category === category) && item.textContent.toLocaleLowerCase("ru-RU").includes(query);
        item.hidden = !matches;
        item.classList.remove("enter");
        if (matches) { count++; void item.offsetWidth; item.classList.add("enter"); }
      });
      $("#menu-count").textContent = pluralPositions(count);
      if ($("#empty-result")) $("#empty-result").hidden = count !== 0;
    };
    filters.forEach(button => button.addEventListener("click", () => { category = button.dataset.filter; applyFilter(); }));
    search?.addEventListener("input", applyFilter);
    $("#clear-search")?.addEventListener("click", () => { search.value = ""; category = "all"; applyFilter(); search.focus(); });
    const initial = new URLSearchParams(location.search).get("category");
    if (filters.some(button => button.dataset.filter === initial)) category = initial;
    if (category !== "all") applyFilter();
  }

  // Scroll transitions and current navigation state.
  const reveal = $$(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add("visible"); observer.unobserve(entry.target); }
      });
    }, { threshold: 0.10 });
    reveal.forEach((element) => observer.observe(element));
  } else reveal.forEach((element) => element.classList.add("visible"));

  // Native dialogs retain focus, close with Escape and restore keyboard focus.
  let previousFocus = null;
  const openDialog = (dialog) => {
    previousFocus = document.activeElement;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";
  };
  $$(".dialog").forEach((dialog) => {
    dialog.querySelectorAll(".close-dialog, .close-confirmation").forEach((btn) =>
      btn.addEventListener("click", () => dialog.close()));
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener("close", () => {
      document.body.style.overflow = "";
      if (previousFocus && document.contains(previousFocus)) previousFocus.focus();
    });
  });
  $("#gallery-open")?.addEventListener("click", () => openDialog($("#gallery-dialog")));
  $$(".gallery-trigger").forEach(button => button.addEventListener("click", () => {
    const dialog = $("#gallery-dialog");
    const photo = dialog.querySelector("img");
    photo.src = button.dataset.gallery;
    photo.alt = button.dataset.alt;
    $("#gallery-title").textContent = button.dataset.title;
    openDialog(dialog);
  }));

  // Demo form: all data stays in this browser. Storage is optional.
  let storage;
  try { storage = window.localStorage; } catch { storage = null; }
  const form = $("#booking-form");
  if (!form) return;
  const dateField = $("#booking-date");
  const timeField = $("#booking-time");
  const guestsField = $("#booking-guests");
  const noteField = $("#booking-note");
  const error = $("#form-error");
  const savedBox = $("#saved-booking");
  let draft = safeRead(storage);
  let draftPersisted = Boolean(draft);
  let toastTimer;
  const toast = (message) => {
    const box = $("#toast");
    box.textContent = message;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove("show"), 3000);
  };
  const showDraft = () => {
    savedBox.hidden = !draft;
    $("#saved-summary").textContent = draft ? summary(draft) : "";
  };
  const updateDate = () => { dateField.min = localDate(); };
  const updateTimes = () => {
    updateDate();
    const now = new Date();
    [...timeField.options].forEach((option) => {
      if (!option.value) return;
      const slot = parseDateTime(dateField.value, option.value);
      option.disabled = Boolean(slot && slot <= now);
      if (option.disabled && option.selected) timeField.value = "";
    });
  };
  updateDate();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  dateField.value = draft ? draft.date : localDate(tomorrow);
  if (draft) {
    timeField.value = draft.time;
    guestsField.value = String(draft.guests);
    noteField.value = draft.note;
  }
  updateTimes();
  showDraft();
  dateField.addEventListener("change", updateTimes);
  form.addEventListener("input", () => { error.hidden = true; });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    updateDate();
    const booking = {
      date: dateField.value,
      time: timeField.value,
      guests: Number(guestsField.value),
      note: noteField.value.trim()
    };
    const problem = validateBooking(booking);
    if (problem) {
      error.textContent = problem;
      error.hidden = false;
      error.scrollIntoView({ block: "nearest" });
      return;
    }
    error.hidden = true;
    draft = booking;
    const persisted = safeSave(storage, booking);
    draftPersisted = persisted;
    showDraft();
    $("#confirmation-summary").textContent = summary(booking) +
      (persisted ? ". Черновик сохранён в этом браузере." : ". Черновик доступен до закрытия страницы.");
    openDialog($("#booking-dialog"));
  });
  $("#clear-booking").addEventListener("click", () => {
    if (draftPersisted && !safeClear(storage)) { toast("Не удалось удалить сохранение из браузера."); return; }
    draftPersisted = false;
    draft = null;
    showDraft();
    timeField.value = "";
    noteField.value = "";
    guestsField.value = "2";
    dateField.value = localDate(tomorrow);
    updateTimes();
    toast("Черновик удалён.");
  });
}

if (typeof module === "object" && module.exports) {
  module.exports = { localDate, parseDateTime, validateBooking, pluralGuests, pluralPositions, summary, safeRead, safeSave, safeClear };
}
if (typeof document !== "undefined") init();