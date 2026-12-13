// Komichi Ryokan — the guest page.
//
// This module builds the page and exports the page object the rest of the site uses:
// site-actions.js registers its methods as agent tools, site.js reads them for the
// confirmation dialog, and the page's own form and buttons call the same methods. There
// is one object, so the assistant and a visitor with no key can never disagree about a
// room or a price.
//
// The business rules live in store.js, which has no DOM. This file is the part that
// draws them.

import { Inn, ROOMS, HOUSE_RULES, yen, longDate, LATE_ARRIVAL_AFTER, FIRST_ARRIVAL } from "./store.js";

/**
 * The guest page: rooms, the calendar strip, the hold form and the receipt panel.
 */
export class App {
  /** The inn's data and rules. One instance for the whole page. */
  static inn = new Inn();

  /** This page object, set when the module runs in a browser or in a test. */
  static page = null;

  /**
   * Build the page and wire its own controls.
   */
  constructor() {
    this.inn = App.inn;
    this.selectedHoldId = null;
    this.renderRooms();
    this.renderCalendar();
    this.renderRules();
    this.fillForm();
    this.renderHolds();
    this.bindForm();
  }

  /**
   * Return what the page knows, for the agent's state read. Plain JSON, copies only.
   *
   * :return: The inn's state with the page's own facts.
   */
  getState() {
    const state = this.inn.getState();
    return {
      ...state,
      holds: state.holds.map((hold) => ({ ...hold })),
      page: this.pageFacts(),
    };
  }

  /**
   * The facts that only the HTML holds: the address, the phone and the links next door.
   *
   * :return: The page's facts, with links as their addresses.
   */
  pageFacts() {
    return {
      address: "3 Komichi Lane, off the mountain road, Takayama",
      phone: "+81 75 000 0000",
      frontDeskUrl: new URL("frontdesk.html", this.base()).href,
      taxiUrl: document.getElementById("partner-taxi-link")?.href || "",
      bathUrl: document.getElementById("partner-bath-link")?.href || "",
      holdFormNote:
        "A visitor can also hold a room by hand in the form under 'Hold a room', which calls the same place_hold operation as the assistant.",
    };
  }

  /**
   * The page's own address, so links work under a subpath.
   *
   * :return: A URL for this page.
   */
  base() {
    return new URL("./", document.baseURI || document.URL);
  }

  /**
   * Ask what is free, without changing anything.
   *
   * :param args: {checkIn, nights, guests, breakfast, dinner}.
   * :return: The availability result.
   */
  checkAvailability(args) {
    return this.inn.checkAvailability(args || {});
  }

  /**
   * Price a proposed hold and spell out what the visitor is agreeing to. The
   * confirmation dialog calls this first: when it refuses, no dialog opens and the
   * agent gets the inn's reason.
   *
   * :param args: The arguments place_hold would get.
   * :return: {ok: true, details} or {ok: false, reason}.
   */
  quoteHold(args) {
    const arrivalRefusal = this.inn.arrivalRefusal(args?.arrivalTime);
    if (arrivalRefusal) {
      return { ok: false, reason: arrivalRefusal.reason };
    }
    const nameRefusal = this.inn.nameRefusal(args?.guestName);
    if (nameRefusal) {
      return { ok: false, reason: nameRefusal.reason };
    }
    const arrival = String(args?.arrivalTime ?? "").trim();
    const name = String(args?.guestName ?? "").trim();
    const quote = this.inn.quote(args);
    if (!quote.ok) {
      return { ok: false, reason: quote.reason };
    }
    if (args?.expectedTotal !== undefined && Number(args.expectedTotal) !== quote.quote.total) {
      return {
        ok: false,
        reason: this.inn.priceMismatchReason(Number(args.expectedTotal), quote.quote),
      };
    }
    const room = ROOMS.find((candidate) => candidate.id === quote.quote.roomId);
    const meals = [quote.quote.breakfast ? "breakfast" : null, quote.quote.dinner ? "dinner" : null].filter(Boolean);
    return {
      ok: true,
      details: {
        Room: `${room.name} — ${room.mats} mats, sleeps ${room.sleeps}`,
        Stay: `${quote.quote.checkInLong} → ${quote.quote.checkOutLong} (${quote.quote.nights} night${quote.quote.nights === 1 ? "" : "s"})`,
        Guests: String(quote.quote.guests),
        Meals: meals.length ? meals.join(" and ") : "none",
        Arrival: arrival + (arrival > LATE_ARRIVAL_AFTER ? " — late, so the owner must agree" : ""),
        Name: name,
        Price: `${quote.quote.totalText}, paid at the inn. Nothing is charged now.`,
        "Hold ends": "24 hours after you press the button, unless the owner answers first",
      },
    };
  }

  /**
   * Place a hold through the inn, and show the receipt on the page.
   *
   * :param args: The validated arguments.
   * :return: {ok: true, hold, receipt} or {ok: false, reason, field}.
   */
  placeHold(args) {
    const result = this.inn.placeHold(args);
    if (result.ok) {
      this.selectedHoldId = result.hold.id;
      this.renderHolds();
      this.clearRefusal("hold-error");
    }
    return result;
  }

  /**
   * Cancel a pending hold.
   *
   * :param args: {holdId}.
   * :return: {ok: true, hold} or {ok: false, reason}.
   */
  cancelHold(args) {
    const result = this.inn.cancelHold(args?.holdId);
    if (result.ok) {
      this.selectedHoldId = result.hold.id;
      this.renderHolds();
    }
    return result;
  }

  /**
   * Keep a partner site's answer with a hold.
   *
   * :param args: {holdId, kind, text}.
   * :return: {ok: true, hold} or {ok: false, reason}.
   */
  recordPartnerAnswer(args) {
    const result = this.inn.recordPartnerAnswer(args?.holdId, args?.kind, args?.text);
    if (result.ok) {
      this.selectedHoldId = result.hold.id;
      this.renderHolds();
    }
    return result;
  }

  /**
   * Add a request the owner must see.
   *
   * :param args: {holdId, note}.
   * :return: {ok: true, hold} or {ok: false, reason}.
   */
  noteSpecialRequest(args) {
    const result = this.inn.noteSpecialRequest(args?.holdId, args?.note);
    if (result.ok) {
      this.selectedHoldId = result.hold.id;
      this.renderHolds();
    }
    return result;
  }

  /**
   * Read one hold back, with its receipt.
   *
   * :param args: {holdId}.
   * :return: {ok: true, hold, receipt} or {ok: false, reason}.
   */
  getHold(args) {
    const result = this.inn.getHold(args?.holdId);
    if (result.ok) {
      return { ...result, receipt: this.inn.receipt(this.inn.find(result.hold.id)) };
    }
    return result;
  }

  /**
   * Draw the six room cards from the inn's own data.
   */
  renderRooms() {
    const list = document.getElementById("room-list");
    if (!list) {
      return;
    }
    const cards = ROOMS.map((room) => {
      const card = document.createElement("article");
      card.className = "card room";

      const name = document.createElement("h3");
      name.textContent = `${room.name} ${room.japanese}`;

      const detail = document.createElement("p");
      detail.className = "room-detail";
      detail.textContent = `${room.mats} mats · sleeps ${room.sleeps} · ${room.tub === "private" ? "private cypress tub" : "shared bath"} · looks onto ${room.view}`;

      const price = document.createElement("p");
      price.className = "room-price";
      price.textContent = `${yen(room.perNight)} a night, for the room`;

      const choose = document.createElement("button");
      choose.type = "button";
      choose.className = "button small ghost";
      choose.textContent = `Hold ${room.name}`;
      choose.dataset.room = room.id;
      choose.addEventListener("click", () => this.chooseRoom(room.id));

      card.append(name, detail, price, choose);
      return card;
    });
    list.replaceChildren(...cards);
  }

  /**
   * Put a room in the hold form and take the visitor there.
   *
   * :param roomId: The room the visitor pressed.
   */
  chooseRoom(roomId) {
    const select = document.getElementById("hold-form-room");
    if (select) {
      select.value = roomId;
    }
    this.updatePrice();
    document.getElementById("hold")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  /**
   * Draw the next two weeks with how many rooms are free each night.
   */
  renderCalendar() {
    const strip = document.getElementById("calendar-strip");
    if (!strip) {
      return;
    }
    const nights = this.inn.calendarStrip(14);
    strip.replaceChildren(...nights.map((night) => {
      const item = document.createElement("li");
      item.className = night.free === 0 ? "night full" : night.weekend ? "night weekend" : "night";
      const day = document.createElement("span");
      day.className = "night-day";
      day.textContent = String(night.dayOfMonth);
      const weekday = document.createElement("span");
      weekday.className = "night-weekday";
      weekday.textContent = night.weekday;
      const free = document.createElement("span");
      free.className = "night-free";
      free.textContent = night.free === 0 ? "full" : `${night.free} free`;
      item.append(day, weekday, free);
      item.title = `${night.dateLong}: ${night.free} of ${night.total} rooms free`;
      return item;
    }));
  }

  /**
   * Draw the house rules.
   */
  renderRules() {
    const list = document.getElementById("rules-list");
    if (!list) {
      return;
    }
    const rows = HOUSE_RULES.map((entry) => {
      const term = document.createElement("dt");
      term.textContent = entry.topic;
      const description = document.createElement("dd");
      description.textContent = entry.rule;
      return [term, description];
    }).flat();
    list.replaceChildren(...rows);
  }

  /**
   * Fill the room list and the date limits in the page's own form.
   */
  fillForm() {
    const select = document.getElementById("hold-form-room");
    if (select) {
      select.replaceChildren(...ROOMS.map((room) => {
        const option = document.createElement("option");
        option.value = room.id;
        option.textContent = `${room.name} — ${room.mats} mats, sleeps ${room.sleeps}, ${yen(room.perNight)}`;
        return option;
      }));
    }
    const date = document.getElementById("hold-form-date");
    if (date) {
      date.min = this.inn.firstNight();
      date.max = this.inn.lastNight();
      if (!date.value) {
        date.value = this.inn.firstNight();
      }
    }
    const note = document.getElementById("calendar-note");
    if (note) {
      note.textContent = `Free rooms by night, from the inn's own book. The website holds rooms from ${longDate(this.inn.firstNight())} to ${longDate(this.inn.lastNight())}.`;
    }
  }

  /**
   * Read the page's own form.
   *
   * :return: The arguments place_hold takes.
   */
  formArguments() {
    const value = (id) => document.getElementById(id)?.value ?? "";
    const checked = (id) => Boolean(document.getElementById(id)?.checked);
    return {
      roomId: value("hold-form-room"),
      checkIn: value("hold-form-date"),
      nights: Number(value("hold-form-nights") || 1),
      guests: Number(value("hold-form-guests") || 1),
      breakfast: checked("hold-form-breakfast"),
      dinner: checked("hold-form-dinner"),
      arrivalTime: value("hold-form-arrival") || "17:00",
      guestName: value("hold-form-name"),
      notes: value("hold-form-notes"),
    };
  }

  /**
   * Wire the page's own form and its live price line.
   */
  bindForm() {
    const form = document.getElementById("hold-form");
    if (!form) {
      return;
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.placeHold(this.formArguments());
      if (!result.ok) {
        this.showRefusal("hold-error", result.reason, result.field);
        return;
      }
      this.clearRefusal("hold-error");
      this.selectHold(result.hold.id);
    });
    for (const id of ["hold-form-room", "hold-form-date", "hold-form-nights", "hold-form-guests", "hold-form-breakfast", "hold-form-dinner"]) {
      document.getElementById(id)?.addEventListener("change", () => this.updatePrice());
    }
    this.updatePrice();
  }

  /**
   * Show what the stay in the form would cost, or why it cannot be held.
   */
  updatePrice() {
    const line = document.getElementById("hold-price");
    if (!line) {
      return;
    }
    const args = this.formArguments();
    const quote = this.inn.quote(args);
    if (!quote.ok) {
      line.textContent = quote.reason;
      return;
    }
    line.textContent = `${quote.quote.roomName}: ${quote.quote.totalText} for ${quote.quote.nights} night${quote.quote.nights === 1 ? "" : "s"}, ${args.guests} guest${args.guests === 1 ? "" : "s"}${args.breakfast || args.dinner ? " with meals" : ""}. Paid at the inn.`;
  }

  /**
   * Show a refusal next to the page's own form.
   *
   * :param id: The element's id.
   * :param reason: What the inn said.
   * :param field: The field it is about, if any.
   */
  showRefusal(id, reason, field) {
    const box = document.getElementById(id);
    if (!box) {
      return;
    }
    box.textContent = reason;
    box.hidden = false;
    box.dataset.field = field || "";
  }

  /**
   * Clear an earlier refusal, without moving focus.
   *
   * :param id: The element's id.
   */
  clearRefusal(id) {
    const box = document.getElementById(id);
    if (!box) {
      return;
    }
    box.textContent = "";
    box.hidden = true;
    delete box.dataset.field;
  }

  /**
   * Draw this browser's holds and the selected receipt.
   */
  renderHolds() {
    const holds = this.inn.listHolds();
    const list = document.getElementById("hold-list");
    const empty = document.getElementById("hold-empty");
    if (empty) {
      empty.hidden = holds.length > 0;
    }
    if (list) {
      list.replaceChildren(...holds.map((hold) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = `hold-row status-${hold.status}`;
        item.dataset.hold = hold.id;
        const code = document.createElement("span");
        code.className = "hold-code";
        code.textContent = hold.id;
        const detail = document.createElement("span");
        detail.className = "hold-detail";
        detail.textContent = `${hold.roomName} · ${hold.checkInLong} · ${hold.guests} guest${hold.guests === 1 ? "" : "s"} · ${hold.totalText}`;
        const status = document.createElement("span");
        status.className = "hold-status";
        status.textContent = this.statusLabel(hold);
        item.append(code, detail, status);
        item.addEventListener("click", () => this.selectHold(hold.id));
        return item;
      }));
    }
    if (this.selectedHoldId) {
      const hold = this.inn.find(this.selectedHoldId);
      if (hold) {
        this.showReceipt(hold);
        return;
      }
    }
    if (holds.length) {
      this.showReceipt(this.inn.find(holds[0].id));
    } else {
      this.hideReceipt();
    }
  }

  /**
   * The words a guest reads for a hold's status.
   *
   * :param hold: A presented hold.
   * :return: A short label.
   */
  statusLabel(hold) {
    switch (hold.status) {
      case "pending":
        return `waiting for the owner · ${hold.expiresInHours}h left`;
      case "confirmed":
        return "confirmed by the owner";
      case "declined":
        return "declined by the owner";
      case "cancelled":
        return "cancelled by you";
      case "expired":
        return "expired after 24 hours";
      default:
        return hold.status;
    }
  }

  /**
   * Select a hold and show its receipt.
   *
   * :param holdId: The hold's code.
   */
  selectHold(holdId) {
    const hold = this.inn.find(holdId);
    if (!hold) {
      return;
    }
    this.selectedHoldId = hold.id;
    this.renderHolds();
  }

  /**
   * Show one hold's receipt, word for word.
   *
   * :param hold: A hold record.
   */
  showReceipt(hold) {
    const receipt = document.getElementById("hold-receipt");
    const empty = document.getElementById("receipt-empty");
    const copyNote = document.getElementById("hold-receipt-copy");
    const text = this.inn.receipt(hold);
    if (receipt) {
      receipt.textContent = text;
      receipt.hidden = false;
    }
    if (empty) {
      empty.hidden = true;
    }
    if (copyNote) {
      copyNote.hidden = false;
    }
  }

  /**
   * Hide the receipt panel when this browser has no holds.
   */
  hideReceipt() {
    const receipt = document.getElementById("hold-receipt");
    const empty = document.getElementById("receipt-empty");
    const copyNote = document.getElementById("hold-receipt-copy");
    if (receipt) {
      receipt.hidden = true;
      receipt.textContent = "";
    }
    if (empty) {
      empty.hidden = false;
    }
    if (copyNote) {
      copyNote.hidden = true;
    }
  }

  /**
   * Redraw the parts of the page that the owner can change from the front desk, so a
   * guest who keeps this tab open sees the answer without reloading.
   */
  refresh() {
    this.renderCalendar();
    this.renderHolds();
  }
}

// Build the page object in a browser or under the tests' DOM stand-in. Node's own
// globals have no document, and this module is only imported where a page exists.
if (typeof document !== "undefined") {
  App.page = new App();
  // The owner answers on another tab; look again now and then.
  if (typeof window !== "undefined" && typeof setInterval === "function") {
    setInterval(() => App.page?.refresh(), 5000);
  }
}

export default App;
