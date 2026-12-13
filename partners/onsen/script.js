// Komichi Lane Bath House — the page.
//
// A slot board and a question form. The board shows which hours are gone today, and the
// form asks the same question the inn's assistant asks through this site's network.

import { BathHouse, BATHS, SLOTS, RULES, CANNOT, SHARED_BATH } from "./store.js";

/**
 * The bath house's page object.
 */
export class App {
  /** The bath house's data and rules. */
  static house = new BathHouse();

  /** This page object. */
  static page = null;

  /**
   * Build the page.
   */
  constructor() {
    this.house = App.house;
    this.renderBaths();
    this.renderBoard();
    this.renderRules();
    this.fillForm();
    this.bindForm();
  }

  /**
   * What the agent reads.
   *
   * :return: The bath house's state and the page's facts.
   */
  getState() {
    return {
      ...this.house.state(),
      page: {
        address: "2 Komichi Lane, Takayama",
        phone: "+81 75 000 0002",
        innUrl: new URL("../inn/", this.base()).href,
      },
    };
  }

  /**
   * The page's own address.
   *
   * :return: A URL for this page.
   */
  base() {
    return new URL("./", document.baseURI || document.URL);
  }

  /**
   * Is a bath free at an hour?
   *
   * :param args: {date, time, bathId, guests}.
   * :return: The answer.
   */
  checkSlot(args) {
    return this.house.checkSlot(args || {});
  }

  /**
   * Draw the two baths.
   */
  renderBaths() {
    const list = document.getElementById("bath-list");
    if (!list) {
      return;
    }
    list.replaceChildren(...BATHS.map((bath) => {
      const card = document.createElement("article");
      card.className = "card bath";
      const title = document.createElement("h3");
      title.textContent = `${bath.name} ${bath.japanese}`;
      const detail = document.createElement("p");
      detail.textContent = `${bath.note} Seats ${bath.seats}.`;
      const price = document.createElement("p");
      price.className = "bath-price";
      price.textContent = `¥${bath.perHour.toLocaleString("en-US")} an hour`;
      card.append(title, detail, price);
      return card;
    }));
  }

  /**
   * Draw today's slots for both baths.
   */
  renderBoard() {
    const board = document.getElementById("slot-board");
    if (!board) {
      return;
    }
    const date = this.house.today();
    const rows = SLOTS.map((time) => {
      const row = document.createElement("tr");
      const hour = document.createElement("th");
      hour.scope = "row";
      hour.textContent = time;
      row.append(hour);
      for (const bath of BATHS) {
        const cell = document.createElement("td");
        const answer = this.house.checkSlot({ date: date, time: time, bathId: bath.id, guests: 1 });
        cell.textContent = answer.ok && answer.available ? "free" : "taken";
        cell.className = answer.ok && answer.available ? "slot free" : "slot taken";
        row.append(cell);
      }
      return row;
    });
    board.replaceChildren(...rows);
    const note = document.getElementById("board-note");
    if (note) {
      note.textContent = `Today, ${date}. A slot is an hour, drawn fresh for you. The keeper takes the booking at the door or on +81 75 000 0002.`;
    }
  }

  /**
   * Draw the rules, the shared bath's note and the limits.
   */
  renderRules() {
    const list = document.getElementById("rule-list");
    if (list) {
      list.replaceChildren(...RULES.map((entry) => {
        const term = document.createElement("dt");
        term.textContent = entry.topic;
        const description = document.createElement("dd");
        description.textContent = entry.rule;
        return [term, description];
      }).flat());
    }
    const shared = document.getElementById("shared-bath");
    if (shared) {
      shared.textContent = `The shared bath: ${SHARED_BATH.hours}, ${SHARED_BATH.price}. ${SHARED_BATH.rule}`;
    }
    const cannot = document.getElementById("cannot-list");
    if (cannot) {
      cannot.replaceChildren(...CANNOT.map((line) => {
        const item = document.createElement("li");
        item.textContent = line;
        return item;
      }));
    }
  }

  /**
   * Fill the question form.
   */
  fillForm() {
    const date = document.getElementById("slot-date");
    if (date) {
      date.min = this.house.today();
      date.max = this.house.lastDate();
      if (!date.value) {
        date.value = this.house.today();
      }
    }
    const time = document.getElementById("slot-time");
    if (time) {
      time.replaceChildren(...SLOTS.map((slot) => {
        const option = document.createElement("option");
        option.value = slot;
        option.textContent = slot;
        return option;
      }));
    }
    const bath = document.getElementById("slot-bath");
    if (bath) {
      bath.replaceChildren(...BATHS.map((entry) => {
        const option = document.createElement("option");
        option.value = entry.id;
        option.textContent = `${entry.name} — seats ${entry.seats}, ¥${entry.perHour.toLocaleString("en-US")}`;
        return option;
      }));
    }
  }

  /**
   * Wire the question form.
   */
  bindForm() {
    const form = document.getElementById("slot-form");
    if (!form) {
      return;
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.ask();
    });
  }

  /**
   * Answer what is in the form.
   *
   * :return: The answer.
   */
  ask() {
    const value = (id) => document.getElementById(id)?.value ?? "";
    const answer = this.checkSlot({
      date: value("slot-date"),
      time: value("slot-time") || SLOTS[0],
      bathId: value("slot-bath"),
      guests: Number(value("slot-guests") || 1),
    });
    const line = document.getElementById("slot-answer");
    if (line) {
      line.hidden = false;
      line.textContent = answer.ok ? answer.note : answer.reason;
      line.className = answer.ok && answer.available ? "quote-line free" : "quote-line busy";
    }
    return answer;
  }
}

if (typeof document !== "undefined") {
  App.page = new App();
}

export default App;
