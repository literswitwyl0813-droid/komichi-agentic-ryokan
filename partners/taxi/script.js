// Komichi Lane Taxi — the page.
//
// One car, three rides, and a quote form that asks the same question the inn's assistant
// asks: is the car free at that time, and what does it cost. The page and the agent call
// the same functions in store.js.

import { Taxi, ROUTES, RULES, CANNOT, CAR } from "./store.js";

/**
 * The taxi's page object.
 */
export class App {
  /** The taxi's data and rules. */
  static taxi = new Taxi();

  /** This page object. */
  static page = null;

  /**
   * Build the page.
   */
  constructor() {
    this.taxi = App.taxi;
    this.renderRoutes();
    this.renderRules();
    this.fillForm();
    this.bindForm();
  }

  /**
   * What the agent reads.
   *
   * :return: The taxi's state and the page's facts.
   */
  getState() {
    return {
      ...this.taxi.state(),
      page: {
        address: "Komichi Lane, by the station road, Takayama",
        phone: "+81 75 000 0001",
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
   * Is the car free, and what does it cost?
   *
   * :param args: {date, time, routeId}.
   * :return: The answer.
   */
  checkPickup(args) {
    return this.taxi.checkPickup(args || {});
  }

  /**
   * Draw the three rides.
   */
  renderRoutes() {
    const list = document.getElementById("route-list");
    if (!list) {
      return;
    }
    list.replaceChildren(...ROUTES.map((route) => {
      const row = document.createElement("tr");
      const name = document.createElement("td");
      name.textContent = route.label;
      const day = document.createElement("td");
      day.textContent = `¥${route.day.toLocaleString("en-US")}`;
      const night = document.createElement("td");
      night.textContent = route.night === route.day ? "the same" : `¥${route.night.toLocaleString("en-US")}`;
      const time = document.createElement("td");
      time.textContent = `${route.minutes} min`;
      row.append(name, day, night, time);
      return row;
    }));
  }

  /**
   * Draw the rules and what the one car cannot do.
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
   * Put today's date and the last date in the quote form.
   */
  fillForm() {
    const date = document.getElementById("quote-date");
    if (date) {
      date.min = this.taxi.today();
      date.max = this.taxi.lastDate();
      if (!date.value) {
        date.value = this.taxi.today();
      }
    }
    const select = document.getElementById("quote-route");
    if (select) {
      select.replaceChildren(...ROUTES.map((route) => {
        const option = document.createElement("option");
        option.value = route.id;
        option.textContent = `${route.label} — ¥${route.day.toLocaleString("en-US")}`;
        return option;
      }));
    }
    const note = document.getElementById("car-note");
    if (note) {
      note.textContent = `${CAR.name} runs ${CAR.firstPickup}-${CAR.lastPickup}, takes ${CAR.seats} passengers and ${CAR.largeBags} large bags.`;
    }
  }

  /**
   * Wire the quote form.
   */
  bindForm() {
    const form = document.getElementById("quote-form");
    if (!form) {
      return;
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.quote();
    });
  }

  /**
   * Show the quote for what is in the form.
   */
  quote() {
    const value = (id) => document.getElementById(id)?.value ?? "";
    const answer = this.checkPickup({ date: value("quote-date"), time: value("quote-time") || "18:00", routeId: value("quote-route") });
    const line = document.getElementById("quote-answer");
    if (!line) {
      return answer;
    }
    line.hidden = false;
    line.textContent = answer.ok ? answer.note : answer.reason;
    line.className = answer.ok && answer.available ? "quote-line free" : "quote-line busy";
    return answer;
  }
}

if (typeof document !== "undefined") {
  App.page = new App();
}

export default App;
