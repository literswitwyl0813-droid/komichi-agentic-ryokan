// The inn's own rules, tested directly, with a pinned clock and an in-memory book.
//
// Run: node --test "inn/tests/*.test.mjs"
//
// These are the numbers a guest would be charged and the refusals a guest would hear, so
// they are worked out by hand from store.js's room list and price rules, not from the
// functions under test.

import assert from "node:assert/strict";
import test from "node:test";
import { Inn, ROOMS, addDays, longDate, yen } from "../store.js";

/** A storage stand-in, so each test starts with an empty book. */
class FakeStorage {
  constructor() {
    this.data = new Map();
  }

  getItem(key) {
    return this.data.has(key) ? this.data.get(key) : null;
  }

  setItem(key, value) {
    this.data.set(key, String(value));
  }
}

/**
 * A clock the test moves by hand. Monday 14 December 2026, 09:00 local.
 */
class Clock {
  constructor(iso = "2026-12-14T09:00:00") {
    this.set(iso);
  }

  set(iso) {
    const [date, time] = iso.split("T");
    const [year, month, day] = date.split("-").map(Number);
    const [hour, minute] = time.split(":").map(Number);
    this.value = new Date(year, month - 1, day, hour, minute, 0);
  }

  now() {
    return new Date(this.value.getTime());
  }

  advanceHours(hours) {
    this.value = new Date(this.value.getTime() + hours * 3600000);
  }
}

/**
 * Build an inn with a pinned clock and an empty book.
 *
 * :return: {inn, clock, storage}.
 */
function build() {
  const clock = new Clock();
  const storage = new FakeStorage();
  const inn = new Inn({ now: () => clock.now(), storage: storage });
  return { inn, clock, storage };
}

/** The stay the tests use: Thursday 17 December 2026, two nights, arriving in the evening. */
const STAY = {
  roomId: "ume",
  checkIn: "2026-12-17",
  nights: 2,
  guests: 2,
  breakfast: true,
  dinner: true,
  arrivalTime: "18:30",
  guestName: "Ana Silva",
};

test("the bookable window starts tomorrow and runs four months out", () => {
  const { inn } = build();
  const window = inn.window();
  assert.equal(window.today, "2026-12-14");
  assert.equal(window.todayLong, "Mon, Dec 14, 2026");
  assert.equal(window.firstNight, "2026-12-15");
  assert.equal(window.lastNight, "2027-04-13");
  assert.equal(window.firstNightLong, "Tue, Dec 15, 2026");
});

test("two nights in the Ume room with both meals cost ¥86,000, worked out by hand", () => {
  const { inn } = build();
  const result = inn.quote(STAY);
  assert.equal(result.ok, true, result.reason);
  // Room 22,000 x 2 nights = 44,000. The Friday night adds 2,000. Breakfast 2,200 x 2
  // guests x 2 nights = 8,800. Dinner 7,800 x 2 guests x 2 nights = 31,200.
  assert.equal(result.quote.roomTotal, 44000);
  assert.deepEqual(result.quote.weekendNightsLong, ["Fri, Dec 18, 2026"]);
  assert.equal(result.quote.weekendTotal, 2000);
  assert.equal(result.quote.breakfastTotal, 8800);
  assert.equal(result.quote.dinnerTotal, 31200);
  assert.equal(result.quote.total, 86000);
  assert.equal(result.quote.totalText, "¥86,000");
  assert.equal(result.quote.checkOut, "2026-12-19");
});

test("a third night takes ¥1,500 off each night, and Thursday to Sunday is two weekend nights", () => {
  const { inn } = build();
  const result = inn.quote({ ...STAY, nights: 3, dinner: false, breakfast: false });
  assert.equal(result.ok, true, result.reason);
  // (22,000 - 1,500) x 3 = 61,500. Friday and Saturday add 2,000 each.
  assert.equal(result.quote.roomNightly, 20500);
  assert.equal(result.quote.roomTotal, 61500);
  assert.deepEqual(result.quote.weekendNightsLong, ["Fri, Dec 18, 2026", "Sat, Dec 19, 2026"]);
  assert.equal(result.quote.total, 65500);
});

test("the cheapest room is the same price whether one guest or two sleep in it", () => {
  const { inn } = build();
  // Sunday 20 December: a weekday night, so no weekend surcharge.
  const one = inn.quote({ roomId: "yuri", checkIn: "2026-12-20", nights: 1, guests: 1 });
  const two = inn.quote({ roomId: "yuri", checkIn: "2026-12-20", nights: 1, guests: 2 });
  assert.equal(one.ok, true, one.reason);
  assert.equal(one.quote.total, 18000);
  assert.equal(two.quote.total, 18000);
});

test("dinner needs two days' notice; tomorrow is too soon", () => {
  const { inn } = build();
  const result = inn.quote({ ...STAY, checkIn: "2026-12-15", nights: 1 });
  assert.equal(result.ok, false);
  assert.equal(result.field, "dinner");
  assert.match(result.reason, /2 days' notice/);
  const withoutDinner = inn.quote({ ...STAY, checkIn: "2026-12-15", nights: 1, dinner: false });
  assert.equal(withoutDinner.ok, true, withoutDinner.reason);
});

test("today, yesterday and next summer are refused, each with the reason a guest needs", () => {
  const { inn } = build();
  const today = inn.quote({ ...STAY, checkIn: "2026-12-14" });
  assert.equal(today.ok, false);
  assert.equal(today.field, "checkIn");
  assert.match(today.reason, /from tomorrow, Tue, Dec 15, 2026/);
  const yesterday = inn.quote({ ...STAY, checkIn: "2026-12-13" });
  assert.equal(yesterday.ok, false);
  const far = inn.quote({ ...STAY, checkIn: "2027-05-01" });
  assert.equal(far.ok, false);
  assert.match(far.reason, /up to Tue, Apr 13, 2027/);
  const nonsense = inn.quote({ ...STAY, checkIn: "2026-02-31" });
  assert.equal(nonsense.ok, false);
});

test("a room that sleeps three refuses four guests and points at a larger one", () => {
  const { inn } = build();
  const result = inn.quote({ ...STAY, guests: 4 });
  assert.equal(result.ok, false);
  assert.equal(result.field, "guests");
  assert.match(result.reason, /The Ume room sleeps 3/);
});

test("the hand-placed bookings hold: only the Kiku room is free on 22 December, nothing on the 28th", () => {
  const { inn } = build();
  const onlyKiku = inn.checkAvailability({ checkIn: "2026-12-22", nights: 1, guests: 2 });
  assert.equal(onlyKiku.ok, true, onlyKiku.reason);
  assert.deepEqual(onlyKiku.rooms.map((room) => room.roomId), ["kiku"]);
  const full = inn.checkAvailability({ checkIn: "2026-12-28", nights: 1, guests: 2 });
  assert.equal(full.ok, true, full.reason);
  assert.deepEqual(full.rooms, []);
  assert.equal(full.roomsTaken.length, 6);
  assert.match(full.note, /Nothing free/);
});

test("a hold takes its room off sale, and its own receipt says it is not a confirmation", () => {
  const { inn } = build();
  const placed = inn.placeHold({ ...STAY, expectedTotal: 86000 });
  assert.equal(placed.ok, true, placed.reason);
  assert.match(placed.hold.id, /^KM-[A-Z0-9]{4}$/);
  assert.equal(placed.hold.status, "pending");
  assert.equal(placed.hold.lateArrival, false);
  assert.equal(placed.receipt.includes(placed.hold.id), true);
  assert.match(placed.receipt, /Not a confirmation/);
  assert.match(placed.receipt, /¥86,000/);
  // The room is now taken on both nights, for everyone.
  const after = inn.checkAvailability({ checkIn: "2026-12-17", nights: 1, guests: 2 });
  assert.equal(after.rooms.some((room) => room.roomId === "ume"), false);
  const second = inn.placeHold({ ...STAY, guestName: "Ken Ito", expectedTotal: 86000 });
  assert.equal(second.ok, false);
  assert.match(second.reason, /taken on Thu, Dec 17, 2026/);
});

test("one hold does not occupy a neighbouring room, and the calendar strip counts it", () => {
  const { inn } = build();
  const before = inn.calendarStrip(14).find((night) => night.date === "2026-12-17");
  inn.placeHold({ ...STAY, expectedTotal: 86000 });
  const after = inn.calendarStrip(14).find((night) => night.date === "2026-12-17");
  assert.equal(after.free, before.free - 1);
  assert.equal(inn.isFree("sakura", "2026-12-17"), false, "the paper book already has Sakura");
  assert.equal(inn.isFree("take", "2026-12-17"), true);
});

test("a total the guest saw that no longer matches is refused, and nothing is held", () => {
  const { inn } = build();
  const stale = inn.placeHold({ ...STAY, expectedTotal: 85999 });
  assert.equal(stale.ok, false);
  assert.equal(stale.field, "expectedTotal");
  assert.match(stale.reason, /¥86,000, not ¥85,999/);
  assert.equal(inn.holds().length, 0);
});

test("an arrival after 21:00 is held, and marked for the owner", () => {
  const { inn } = build();
  const late = inn.placeHold({ ...STAY, arrivalTime: "21:40", expectedTotal: 86000 });
  assert.equal(late.ok, true, late.reason);
  assert.equal(late.hold.lateArrival, true);
  assert.match(late.receipt, /late arrival, the owner must agree/);
  const tooEarly = inn.placeHold({ ...STAY, arrivalTime: "14:00", expectedTotal: 86000 });
  assert.equal(tooEarly.ok, false);
  assert.equal(tooEarly.field, "arrivalTime");
  const tooLate = inn.placeHold({ ...STAY, arrivalTime: "23:30", expectedTotal: 86000 });
  assert.equal(tooLate.ok, false);
  const notATime = inn.placeHold({ ...STAY, arrivalTime: "evening", expectedTotal: 86000 });
  assert.equal(notATime.ok, false);
  assert.match(notATime.reason, /HH:MM/);
});

test("a name shorter than two letters or longer than eighty is refused", () => {
  const { inn } = build();
  const short = inn.placeHold({ ...STAY, guestName: "A", expectedTotal: 86000 });
  assert.equal(short.ok, false);
  assert.equal(short.field, "guestName");
  const long = inn.placeHold({ ...STAY, guestName: "A".repeat(81), expectedTotal: 86000 });
  assert.equal(long.ok, false);
  assert.equal(long.field, "guestName");
  const padded = inn.placeHold({ ...STAY, guestName: "  Ana Silva  ", expectedTotal: 86000 });
  assert.equal(padded.ok, true, padded.reason);
  assert.equal(padded.hold.guestName, "Ana Silva");
});

test("cancelling a pending hold puts the room back on sale", () => {
  const { inn } = build();
  const placed = inn.placeHold({ ...STAY, expectedTotal: 86000 });
  const cancelled = inn.cancelHold(placed.hold.id, "found a nearer inn");
  assert.equal(cancelled.ok, true, cancelled.reason);
  assert.equal(cancelled.hold.status, "cancelled");
  assert.equal(cancelled.hold.ownerNote, "found a nearer inn");
  assert.equal(inn.isFree("ume", "2026-12-17"), true);
  const again = inn.cancelHold(placed.hold.id);
  assert.equal(again.ok, false);
  assert.match(again.reason, /already cancelled/);
});

test("after 24 hours a hold expires by itself, without anyone touching it", () => {
  const { inn, clock } = build();
  const placed = inn.placeHold({ ...STAY, expectedTotal: 86000 });
  clock.advanceHours(23);
  assert.equal(inn.getHold(placed.hold.id).hold.status, "pending");
  assert.equal(inn.isFree("ume", "2026-12-17"), false);
  clock.advanceHours(1);
  const expired = inn.getHold(placed.hold.id).hold;
  assert.equal(expired.status, "expired");
  assert.equal(expired.expiresInHours, 0);
  assert.equal(inn.isFree("ume", "2026-12-17"), true);
  const cancel = inn.cancelHold(placed.hold.id);
  assert.equal(cancel.ok, false);
  assert.match(cancel.reason, /ran out/);
});

test("the owner confirms and declines; a confirmed stay is nobody else's to cancel", () => {
  const { inn } = build();
  const placed = inn.placeHold({ ...STAY, expectedTotal: 86000 });
  const confirmed = inn.confirmHold(placed.hold.id);
  assert.equal(confirmed.ok, true, confirmed.reason);
  assert.equal(confirmed.hold.status, "confirmed");
  assert.equal(inn.isFree("ume", "2026-12-17"), false);
  const guestCancel = inn.cancelHold(placed.hold.id);
  assert.equal(guestCancel.ok, false);
  assert.match(guestCancel.reason, /only the inn can cancel/);
  const twice = inn.confirmHold(placed.hold.id);
  assert.equal(twice.ok, false);

  const other = inn.placeHold({ ...STAY, roomId: "take", guests: 2, expectedTotal: inn.quote({ ...STAY, roomId: "take" }).quote.total });
  assert.equal(other.ok, true, other.reason);
  const declined = inn.declineHold(other.hold.id, "The kitchen is closed that week.");
  assert.equal(declined.ok, true, declined.reason);
  assert.equal(declined.hold.status, "declined");
  assert.match(declined.hold.ownerNote, /kitchen is closed/);
  assert.equal(inn.confirmHold(other.hold.id).ok, false);
});

test("a partner's answer replaces the earlier one of its kind and lands in the receipt", () => {
  const { inn } = build();
  const placed = inn.placeHold({ ...STAY, expectedTotal: 86000 });
  const taxi = inn.recordPartnerAnswer(placed.hold.id, "pickup", "A car can meet the 21:40 train; ¥1,800 to the door.");
  assert.equal(taxi.ok, true, taxi.reason);
  assert.equal(taxi.hold.extras.length, 1);
  const replaced = inn.recordPartnerAnswer(placed.hold.id, "pickup", "One car at 21:40 for ¥1,600.");
  assert.equal(replaced.hold.extras.length, 1);
  assert.match(replaced.hold.extras[0].text, /¥1,600/);
  const bath = inn.recordPartnerAnswer(placed.hold.id, "bath", "The 20:00 cypress bath is free, ¥2,500 for the hour.");
  assert.equal(bath.hold.extras.length, 2);
  const receipt = inn.receipt(inn.find(placed.hold.id));
  assert.match(receipt, /Lane taxi: One car at 21:40/);
  assert.match(receipt, /Bath house: The 20:00 cypress bath/);
  const wrongKind = inn.recordPartnerAnswer(placed.hold.id, "dinner", "something");
  assert.equal(wrongKind.ok, false);
  assert.equal(wrongKind.field, "kind");
});

test("a note for the owner is appended, not overwritten, and shows on the receipt", () => {
  const { inn } = build();
  const placed = inn.placeHold({ ...STAY, notes: "One guest cannot eat shellfish.", expectedTotal: 86000 });
  const added = inn.noteSpecialRequest(placed.hold.id, "Arriving on the last train, 22:40.");
  assert.equal(added.ok, true, added.reason);
  assert.match(added.hold.notes, /shellfish/);
  assert.match(added.hold.notes, /last train/);
  assert.match(inn.receipt(inn.find(placed.hold.id)), /Note for the owner: One guest cannot eat shellfish\. \| Arriving/);
  const tooLong = inn.noteSpecialRequest(placed.hold.id, "x".repeat(281));
  assert.equal(tooLong.ok, false);
});

test("a hold code that is not in this browser is refused, with the reason that matters", () => {
  const { inn } = build();
  const missing = inn.getHold("KM-ZZZZ");
  assert.equal(missing.ok, false);
  assert.match(missing.reason, /Holds live in the browser that made them/);
  assert.equal(inn.cancelHold("KM-ZZZZ").ok, false);
  assert.equal(inn.noteSpecialRequest("KM-ZZZZ", "a note").ok, false);
});

test("the state read carries what the agent needs and the page's own facts", () => {
  const { inn } = build();
  inn.placeHold({ ...STAY, expectedTotal: 86000 });
  const state = inn.getState();
  assert.equal(state.inn.rooms.length, 6);
  assert.equal(state.inn.rooms.find((room) => room.roomId === "matsu").perNightText, "¥40,000");
  assert.equal(state.window.firstNight, "2026-12-15");
  assert.equal(state.days.length, 14);
  assert.equal(state.holds.length, 1);
  assert.equal(state.holds[0].status, "pending");
  assert.ok(state.inn.cannot.some((line) => line.includes("confirm a stay on its own")));
  assert.ok(state.inn.rules.some((rule) => rule.topic === "Bath"));
  const rules = inn.houseRules();
  assert.equal(rules.cannot.length, state.inn.cannot.length);
  assert.match(JSON.stringify(state), /Komichi Ryokan/);
});

test("every room in the price list is priced per night in yen and sleeps at least one guest", () => {
  const { inn } = build();
  assert.equal(ROOMS.length, 6);
  const nights = inn.calendarStrip(30);
  for (const room of ROOMS) {
    assert.ok(Number.isInteger(room.perNight) && room.perNight > 0, room.id);
    const free = nights.find((night) => night.date > inn.today() && inn.isFree(room.id, night.date));
    assert.ok(free, `${room.id} is never free in the next month`);
    const quote = inn.quote({ roomId: room.id, checkIn: free.date, nights: 1, guests: 1 });
    assert.equal(quote.ok, true, `${room.id}: ${quote.reason}`);
    const expected = room.perNight + (free.weekend ? 2000 : 0);
    assert.equal(quote.quote.total, expected, `${room.id} on ${free.date}`);
  }
  assert.equal(yen(86000), "¥86,000");
  assert.equal(longDate(addDays("2026-12-31", 1)), "Fri, Jan 1, 2027");
});
