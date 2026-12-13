// The owner's front desk: the half of the product that makes the rest believable.
//
// It reads the same hold book as the guest page (store.js, kept in this browser), lists
// what is waiting, and offers one button to confirm and one to decline. Confirming is a
// person's act: it is not registered as an agent action anywhere on this site, so no
// model can reach it.
//
// A real inn would put this behind a login and a server. This demo says so in its README.

import { Inn, moment } from "./store.js";

/**
 * The owner's inbox of holds.
 */
export class FrontDesk {
  /** The inn's hold book. */
  static inn = new Inn();

  /** The page object, set when the module runs. */
  static page = null;

  /**
   * Build the desk and start watching the book.
   */
  constructor() {
    this.inn = FrontDesk.inn;
    this.render();
  }

  /**
   * Draw both lists from the book.
   */
  render() {
    const holds = this.inn.listHolds();
    const pending = holds.filter((hold) => hold.status === "pending");
    const decided = holds.filter((hold) => hold.status !== "pending");
    this.renderPending(pending);
    this.renderDecided(decided);
    this.renderCounts(holds, pending);
  }

  /**
   * Show the counts above the list.
   *
   * :param holds: All holds.
   * :param pending: The ones waiting.
   */
  renderCounts(holds, pending) {
    const counts = document.getElementById("desk-counts");
    if (!counts) {
      return;
    }
    const confirmed = holds.filter((hold) => hold.status === "confirmed").length;
    counts.textContent = `${pending.length} waiting · ${confirmed} confirmed · ${holds.length} in the book`;
  }

  /**
   * Draw the holds that are waiting for an answer.
   *
   * :param pending: The presented holds.
   */
  renderPending(pending) {
    const list = document.getElementById("hold-cards");
    const empty = document.getElementById("desk-empty");
    if (empty) {
      empty.hidden = pending.length > 0;
    }
    if (!list) {
      return;
    }
    list.replaceChildren(...pending.map((hold) => this.card(hold)));
  }

  /**
   * Build one hold card, with everything the owner needs to decide.
   *
   * :param hold: A presented hold.
   * :return: The card element.
   */
  card(hold) {
    const card = document.createElement("article");
    card.className = `card hold-card${hold.lateArrival ? " late" : ""}`;
    card.dataset.hold = hold.id;

    const head = document.createElement("div");
    head.className = "hold-card-head";
    const title = document.createElement("h3");
    title.textContent = `${hold.id} · ${hold.roomName}`;
    const status = document.createElement("span");
    status.className = "hold-status";
    status.textContent = `waiting · ${hold.expiresInHours}h left`;
    head.append(title, status);

    const facts = document.createElement("dl");
    facts.className = "hold-facts";
    const rows = [
      ["Guest", hold.guestName],
      ["Stay", `${hold.checkInLong} → ${hold.checkOutLong} (${hold.nights} night${hold.nights === 1 ? "" : "s"})`],
      ["Guests", String(hold.guests)],
      ["Meals", [hold.breakfast ? "breakfast" : null, hold.dinner ? "dinner" : null].filter(Boolean).join(" and ") || "none"],
      ["Arrival", `${hold.arrivalTime}${hold.lateArrival ? " — late, your door" : ""}`],
      ["Price", `${hold.totalText}, paid at the inn`],
      ["Placed", moment(hold.createdAt)],
      ["Expires", `${moment(hold.expiresAt)} (${hold.expiresInHours}h)`],
    ];
    if (hold.notes) {
      rows.push(["Note from the guest", hold.notes]);
    }
    for (const extra of hold.extras) {
      rows.push([extra.kind === "pickup" ? "Lane taxi" : "Bath house", extra.text]);
    }
    for (const [label, value] of rows) {
      const term = document.createElement("dt");
      term.textContent = label;
      const description = document.createElement("dd");
      description.textContent = value;
      facts.append(term, description);
    }

    const actions = document.createElement("div");
    actions.className = "hold-card-actions";
    const note = document.createElement("input");
    note.type = "text";
    note.maxLength = 120;
    note.className = "decline-note";
    note.placeholder = "Words for the guest, if you decline";
    note.dataset.declineNote = hold.id;

    const confirmButton = document.createElement("button");
    confirmButton.type = "button";
    confirmButton.className = "button";
    confirmButton.textContent = "Confirm this stay";
    confirmButton.addEventListener("click", () => this.answer(hold.id, "confirm", ""));

    const declineButton = document.createElement("button");
    declineButton.type = "button";
    declineButton.className = "button ghost";
    declineButton.textContent = "Decline";
    declineButton.addEventListener("click", () => this.answer(hold.id, "decline", note.value));

    actions.append(note, confirmButton, declineButton);
    card.append(head, facts, actions);
    return card;
  }

  /**
   * Confirm or decline a hold, then redraw.
   *
   * :param holdId: The hold's code.
   * :param decision: "confirm" or "decline".
   * :param reason: Words for the guest, used on a decline.
   */
  answer(holdId, decision, reason) {
    const result = decision === "confirm" ? this.inn.confirmHold(holdId) : this.inn.declineHold(holdId, reason);
    this.render();
    if (!result.ok) {
      // Redrawing replaces the counts line, so the refusal goes on top of the new counts.
      const message = document.getElementById("desk-counts");
      if (message) {
        message.textContent = `${message.textContent} · ${result.reason}`;
      }
    }
  }

  /**
   * Draw the holds the owner has already answered.
   *
   * :param decided: The presented holds.
   */
  renderDecided(decided) {
    const list = document.getElementById("decided-list");
    const empty = document.getElementById("decided-empty");
    if (empty) {
      empty.hidden = decided.length > 0;
    }
    if (!list) {
      return;
    }
    list.replaceChildren(...decided.map((hold) => {
      const item = document.createElement("li");
      item.className = `decided status-${hold.status}`;
      const what = document.createElement("span");
      what.className = "decided-what";
      what.textContent = `${hold.id} · ${hold.roomName} · ${hold.checkInLong} · ${hold.guestName} · ${hold.totalText}`;
      const status = document.createElement("span");
      status.className = "hold-status";
      status.textContent = hold.status + (hold.ownerNote ? ` — “${hold.ownerNote}”` : "");
      item.append(what, status);
      return item;
    }));
  }
}

if (typeof document !== "undefined") {
  FrontDesk.page = new FrontDesk();
  if (typeof window !== "undefined" && typeof setInterval === "function") {
    setInterval(() => FrontDesk.page?.render(), 3000);
  }
}

export default FrontDesk;
