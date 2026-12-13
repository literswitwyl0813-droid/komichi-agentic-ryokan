// The owner's front desk, against the page's real HTML, with a stand-in DOM.
//
// Run: node --test "inn/tests/*.test.mjs"
//
// The desk reads the same hold book as the guest page, so this test places a hold the way
// a guest would and then operates the buttons the owner presses.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { StubDocument } from "./stub_document.mjs";

globalThis.document = StubDocument.fromHtml(await readFile(new URL("../frontdesk.html", import.meta.url), "utf8"), "http://localhost:8080/frontdesk.html");
const { FrontDesk } = await import("../frontdesk.js");
// The desk's page object, and its own book with a pinned clock. This test does not load
// the guest page, so it places holds through the store the way that page would.
const { Inn } = await import("../store.js");
const inn = new Inn({ now: () => new Date(2026, 11, 14, 9, 0, 0) });
const desk = FrontDesk.page;
desk.inn = inn;

/** Place a hold in the desk's book.
 *
 * :param args: Arguments for placeHold.
 * :return: The result.
 */
function place(args) {
  return inn.placeHold(args);
}

/** The stay the desk tests use. */
const STAY = {
  roomId: "ume",
  checkIn: "2026-12-17",
  nights: 2,
  guests: 2,
  breakfast: true,
  dinner: false,
  arrivalTime: "21:40",
  guestName: "Ana Silva",
  notes: "One guest cannot eat shellfish.",
  expectedTotal: 54800,
};

test("an empty book says so, in the desk's own words", () => {
  inn.saveHolds([]);
  desk.render();
  assert.equal(document.getElementById("desk-empty").hidden, false);
  assert.equal(document.getElementById("desk-counts").textContent, "0 waiting · 0 confirmed · 0 in the book");
  assert.deepEqual(document.getElementById("hold-cards").children, []);
});

test("a hold placed by a guest appears with everything the owner needs to decide", () => {
  const placed = place(STAY);
  assert.equal(placed.ok, true, placed.reason);
  desk.render();
  const cards = document.getElementById("hold-cards").children;
  assert.equal(cards.length, 1);
  const card = cards[0];
  assert.match(card.className, /hold-card late/);
  const facts = card.children[1];
  const text = facts.children.map((child) => child.textContent).join(" | ");
  assert.match(text, /Ana Silva/);
  assert.match(text, /Thu, Dec 17, 2026 → Sat, Dec 19, 2026 \(2 nights\)/);
  assert.match(text, /21:40 — late, your door/);
  assert.match(text, /¥54,800, paid at the inn/);
  assert.match(text, /One guest cannot eat shellfish/);
  assert.equal(document.getElementById("desk-empty").hidden, true);
  assert.equal(document.getElementById("desk-counts").textContent, "1 waiting · 0 confirmed · 1 in the book");
});

test("the confirm button confirms, and the hold moves to the answered list", () => {
  const holdId = inn.listHolds()[0].id;
  const card = document.getElementById("hold-cards").children[0];
  const buttons = card.children[2].children.filter((child) => child.tag === "button" || child.textContent);
  const confirm = buttons.find((button) => button.textContent === "Confirm this stay");
  assert.ok(confirm, "the card has no confirm button");
  confirm.dispatch("click");
  assert.equal(inn.find(holdId).status, "confirmed");
  assert.deepEqual(document.getElementById("hold-cards").children, []);
  const decided = document.getElementById("decided-list").children;
  assert.equal(decided.length, 1);
  assert.match(decided[0].children[0].textContent, new RegExp(holdId));
  assert.match(decided[0].children[1].textContent, /confirmed/);
  assert.equal(document.getElementById("desk-counts").textContent, "0 waiting · 1 confirmed · 1 in the book");
});

test("declining keeps the owner's words for the guest", () => {
  inn.saveHolds([]);
  const placed = place({ ...STAY, roomId: "take", guests: 3, expectedTotal: 71200 });
  assert.equal(placed.ok, true, placed.reason);
  desk.render();
  const card = document.getElementById("hold-cards").children[0];
  const note = card.children[2].children.find((child) => child.tag === "input");
  note.value = "The kitchen is closed for a funeral that week.";
  const decline = card.children[2].children.find((child) => child.textContent === "Decline");
  decline.dispatch("click");
  assert.equal(inn.find(placed.hold.id).status, "declined");
  assert.equal(inn.find(placed.hold.id).ownerNote, "The kitchen is closed for a funeral that week.");
  const decided = document.getElementById("decided-list").children;
  assert.match(decided[0].children[1].textContent, /declined — “The kitchen is closed/);
});

test("a failed answer is reported where the owner is looking", () => {
  inn.saveHolds([]);
  const placed = place({ ...STAY, roomId: "take", guests: 3, expectedTotal: 71200 });
  assert.equal(placed.ok, true, placed.reason);
  desk.answer(placed.hold.id, "confirm", "");
  desk.answer(placed.hold.id, "confirm", "");
  assert.match(document.getElementById("desk-counts").textContent, /already confirmed/);
});
