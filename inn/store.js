// Komichi Ryokan — the inn's data and its rules, with no DOM.
//
// One module holds the rooms, the calendar, the prices, the house rules and the hold
// book. The guest page (script.js), the owner's front desk (frontdesk.js), the agent
// actions (site-actions.js) and the bridge that partner sites call all use this same
// code, so a rule can only be written once and can only be broken in one place.
//
// It is deliberately DOM-free: the node tests build a store with a fixed clock and an
// in-memory storage, and drive the same functions the browser does.
//
// A hold is the unit of work here, not an order. It reserves one room for one stay for
// 24 hours, takes no money, and is only a request until the owner confirms it. See
// README.md for why.

/**
 * The six rooms. `perNight` is the room rate in yen, for the room and not per guest.
 * `tub` is "private" when the room has its own cypress tub.
 */
export const ROOMS = [
  { id: "yuri", name: "Yuri", japanese: "百合", mats: 4.5, sleeps: 2, perNight: 18000, tub: "shared", view: "the lane" },
  { id: "sakura", name: "Sakura", japanese: "桜", mats: 6, sleeps: 2, perNight: 22000, tub: "shared", view: "the garden" },
  { id: "ume", name: "Ume", japanese: "梅", mats: 6, sleeps: 3, perNight: 22000, tub: "shared", view: "the lane" },
  { id: "take", name: "Take", japanese: "竹", mats: 8, sleeps: 4, perNight: 28000, tub: "private", view: "the maple" },
  { id: "kiku", name: "Kiku", japanese: "菊", mats: 10, sleeps: 4, perNight: 34000, tub: "private", view: "the garden" },
  { id: "matsu", name: "Matsu", japanese: "松", mats: 12, sleeps: 5, perNight: 40000, tub: "private", view: "the mountain road" },
];

/** Meal prices in yen, per guest per night. */
export const MEALS = {
  breakfast: 2200,
  dinner: 7800,
};

/** A weekend night is a Friday or a Saturday, charged per room. */
export const WEEKEND_SURCHARGE = 2000;

/** Three nights or more take this much off each night. */
export const LONG_STAY_DISCOUNT = 1500;

/** Stays the website can hold: one night up to this many. */
export const MAX_NIGHTS = 7;

/** How far ahead the website takes holds, in days from today. */
export const BOOKING_WINDOW_DAYS = 120;

/** A hold lasts this long unless the owner confirms or declines it. */
export const HOLD_HOURS = 24;

/** Dinner needs this many days' notice, counted from today. */
export const DINNER_NOTICE_DAYS = 2;

/** The latest arrival the website may hold a room for. The owner confirms it. */
export const LATE_ARRIVAL_AFTER = "21:00";
export const LAST_ARRIVAL = "23:00";
export const FIRST_ARRIVAL = "15:00";

/** Free rooms are seeded this far ahead, so a demo looks like a working inn. */
const SEED_DAYS = 60;

/**
 * Hand-placed bookings, by the number of days after today. They keep the demo's key
 * dates honest whatever day it is run: one date with a single room left, one full date.
 */
const SEED_TAKEN = new Map([
  [3, ["yuri", "sakura"]],
  [8, ["yuri", "sakura", "ume", "take", "matsu"]],
  [11, ["ume", "kiku"]],
  [14, ROOMS.map((room) => room.id)],
  [19, ["yuri", "matsu"]],
  [25, ["sakura", "take", "kiku"]],
]);

/**
 * The house rules, as the owner writes them. Facts here are the ones an agent cannot
 * guess and a booking platform cannot express, so they are read through an action and
 * never copied into an agent's instructions.
 */
export const HOUSE_RULES = [
  {
    topic: "Bath",
    rule:
      "The shared cypress bath is open 06:00-09:00 and 16:00-23:00. Guests with tattoos are asked not to use the shared bath; the three rooms with a private tub, and the private slots at the bath house two doors down, are open to you.",
  },
  {
    topic: "Dinner",
    rule:
      "Dinner is the owner's set menu, served at 18:00 or 19:00, and is booked at least two days ahead. Tell us about allergies when you book: the kitchen adapts most of the menu, but it is one small kitchen and cannot promise a nut-free room.",
  },
  {
    topic: "Arrival",
    rule:
      "Check-in is 15:00-21:00. If you will arrive later, say so when you book. The door is locked at 21:00, and the owner waits up only for guests who told us.",
  },
  {
    topic: "Departure",
    rule: "Check-out is by 10:00. Bags can stay by the door until 16:00.",
  },
  {
    topic: "Children",
    rule: "Children of any age are welcome. There are no cots, and the walls are thin.",
  },
  {
    topic: "Smoking",
    rule: "No smoking indoors, the garden room included. There is an ashtray by the back door.",
  },
  {
    topic: "Shoes",
    rule: "Please take off your shoes at the entrance. Slippers are by the step.",
  },
  {
    topic: "Pets",
    rule: "No pets. The owner's cat, Toki, is not a pet and does not take bookings.",
  },
  {
    topic: "Quiet",
    rule: "The lane is quiet after 22:00. Sound carries through the paper screens.",
  },
  {
    topic: "Payment",
    rule:
      "This website holds a room and takes no money. You pay at the inn on the day, in cash or by card.",
  },
];

/** What this website does not do, in the inn's own words. */
export const CANNOT = [
  "take payment, a deposit or card details",
  "confirm a stay on its own: only the owner confirms",
  "change a held stay; cancel it and place a new hold",
  "book dinner for tonight or tomorrow",
  "arrange an airport pickup or a taxi; the lane taxi and the bath house are separate sites",
  "store luggage overnight",
  "hold more than one room in a single hold",
  "take a booking for today, or more than four months ahead",
];

/**
 * Two-letter weekday names, for the dates the agent and the page show.
 */
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Format a date as YYYY-MM-DD in the local calendar.
 *
 * :param date: A Date.
 * :return: The date as an ISO date string.
 */
export function isoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parse a YYYY-MM-DD string as local midnight.
 *
 * :param iso: The date string.
 * :return: A Date, or null when the string is not a real date.
 */
export function parseIsoDate(iso) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return null;
  }
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

/**
 * Add days to an ISO date string.
 *
 * :param iso: The date string.
 * :param days: How many days to add, which may be negative.
 * :return: The new date string.
 */
export function addDays(iso, days) {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

/**
 * Write a date the way a person reads it, with its weekday.
 *
 * :param iso: The date string.
 * :return: For example "Fri, Dec 18, 2026".
 */
export function longDate(iso) {
  const date = parseIsoDate(iso);
  if (!date) {
    return iso;
  }
  return `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/**
 * Write a moment the way the guest's own clock reads it, with the zone short-named.
 *
 * :param iso: An ISO timestamp.
 * :return: For example "14 Dec 2026, 10:30 GMT+9".
 */
export function moment(iso) {
  const date = new Date(iso);
  return date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Write an amount in yen as the page shows it.
 *
 * :param amount: An amount in yen.
 * :return: For example "¥58,000".
 */
export function yen(amount) {
  return `¥${Number(amount).toLocaleString("en-US")}`;
}

/**
 * A small storage wrapper, so the tests can run without localStorage.
 */
class MemoryStorage {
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
 * Komichi's rooms, prices, calendar and hold book.
 */
export class Inn {
  /** Where the hold book lives in browser storage. */
  static HOLDS_KEY = "komichi.holds.v1";

  /**
   * Build the inn.
   *
   * :param options: Optional {now, storage, idSeed}. `now` returns a Date and defaults to
   *   the system clock; the tests pin it. `storage` needs getItem and setItem; the tests
   *   pass an in-memory one. `idSeed` makes hold ids predictable in tests.
   */
  constructor(options = {}) {
    this.now = options.now || (() => new Date());
    this.storage = options.storage || Inn.defaultStorage();
    this.idSeed = options.idSeed || 0;
  }

  /**
   * Return the browser's localStorage, or an in-memory stand-in where there is none.
   *
   * :return: A storage object.
   */
  static defaultStorage() {
    try {
      if (typeof localStorage !== "undefined" && localStorage) {
        return localStorage;
      }
    } catch (error) {
      // Some browsers throw when storage is blocked; the inn then works for this visit.
    }
    return new MemoryStorage();
  }

  /**
   * Today, in the inn's own calendar.
   *
   * :return: An ISO date string.
   */
  today() {
    return isoDate(this.now());
  }

  /**
   * The first night the website can hold, which is tomorrow: today is by phone only.
   *
   * :return: An ISO date string.
   */
  firstNight() {
    return addDays(this.today(), 1);
  }

  /**
   * The last night the website can hold.
   *
   * :return: An ISO date string.
   */
  lastNight() {
    return addDays(this.today(), BOOKING_WINDOW_DAYS);
  }

  /**
   * The dates the agent and the page quote, with the weekday spelled out, so the model
   * never has to work out what day "2026-12-18" is.
   *
   * :return: The today, first night and last night, each as a string and with its weekday.
   */
  window() {
    const today = this.today();
    const first = this.firstNight();
    const last = this.lastNight();
    return {
      today: today,
      todayLong: longDate(today),
      firstNight: first,
      firstNightLong: longDate(first),
      lastNight: last,
      lastNightLong: longDate(last),
    };
  }

  /**
   * Read the hold book.
   *
   * :return: A list of holds, oldest first.
   */
  holds() {
    const raw = this.storage.getItem(Inn.HOLDS_KEY);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  /**
   * Write the hold book.
   *
   * :param holds: The holds to store.
   */
  saveHolds(holds) {
    this.storage.setItem(Inn.HOLDS_KEY, JSON.stringify(holds));
  }

  /**
   * Say whether a hold still holds the room, which depends on the clock rather than on a
   * flag: a pending hold whose 24 hours are up is expired even if nobody looked at it.
   *
   * :param hold: A hold record.
   * :return: "pending", "confirmed", "declined", "cancelled" or "expired".
   */
  statusOf(hold) {
    if (hold.status === "pending" && Date.parse(hold.expiresAt) <= this.now().getTime()) {
      return "expired";
    }
    return hold.status;
  }

  /**
   * Say whether a hold still occupies its room.
   *
   * :param hold: A hold record.
   * :return: True for a pending or confirmed hold.
   */
  occupiesRoom(hold) {
    const status = this.statusOf(hold);
    return status === "pending" || status === "confirmed";
  }

  /**
   * List the nights of a stay.
   *
   * :param checkIn: The first night, as an ISO date.
   * :param nights: How many nights.
   * :return: The ISO dates of each night.
   */
  stayNights(checkIn, nights) {
    const dates = [];
    for (let index = 0; index < nights; index += 1) {
      dates.push(addDays(checkIn, index));
    }
    return dates;
  }

  /**
   * How many days after today an ISO date is.
   *
   * :param iso: The date string.
   * :return: The difference in days, or NaN for a date that does not parse.
   */
  daysFromToday(iso) {
    const date = parseIsoDate(iso);
    if (!date) {
      return Number.NaN;
    }
    const start = parseIsoDate(this.today());
    return Math.round((date.getTime() - start.getTime()) / 86400000);
  }

  /**
   * The rooms the paper book already has on a date: a few hand-placed bookings, and a
   * stable scatter of others so the week looks lived in.
   *
   * :param date: An ISO date.
   * :return: A list of room ids.
   */
  bookedByPaper(date) {
    const offset = this.daysFromToday(date);
    if (SEED_TAKEN.has(offset)) {
      return SEED_TAKEN.get(offset);
    }
    if (offset < 0 || offset > SEED_DAYS) {
      return [];
    }
    // A small, stable hash of the date, so the same day always shows the same rooms.
    let hash = 7;
    for (const character of date) {
      hash = (hash * 31 + character.charCodeAt(0)) % 100003;
    }
    const taken = hash % 4;
    if (taken === 0) {
      return [];
    }
    return ROOMS.slice(0, taken).map((room) => room.id);
  }

  /**
   * The rooms a date cannot be booked in: the paper book's, and every room a live hold
   * is sitting on.
   *
   * :param date: An ISO date.
   * :return: A sorted list of room ids.
   */
  takenRooms(date) {
    const taken = new Set(this.bookedByPaper(date));
    for (const hold of this.holds()) {
      if (!this.occupiesRoom(hold)) {
        continue;
      }
      if (this.stayNights(hold.checkIn, hold.nights).includes(date)) {
        taken.add(hold.roomId);
      }
    }
    return [...taken].sort();
  }

  /**
   * Say whether one room is free on one night.
   *
   * :param roomId: The room.
   * :param date: An ISO date.
   * :return: True when nothing holds it.
   */
  isFree(roomId, date) {
    return !this.takenRooms(date).includes(roomId);
  }

  /**
   * The first night of a stay that has no room left.
   *
   * :param roomId: The room.
   * :param checkIn: The first night.
   * :param nights: How many nights.
   * :return: The first taken date, or null when the whole stay is free.
   */
  firstTakenNight(roomId, checkIn, nights) {
    for (const date of this.stayNights(checkIn, nights)) {
      if (!this.isFree(roomId, date)) {
        return date;
      }
    }
    return null;
  }

  /**
   * Say whether a night is charged the weekend rate.
   *
   * :param date: An ISO date.
   * :return: True for a Friday or a Saturday night.
   */
  isWeekendNight(date) {
    const day = parseIsoDate(date).getDay();
    return day === 5 || day === 6;
  }

  /**
   * Work out a stay's price, and check it against the inn's rules, without changing
   * anything. This one function answers both the page's price display and the agent's
   * availability check, so the two can never disagree.
   *
   * :param request: {roomId, checkIn, nights, guests, breakfast, dinner}.
   * :return: {ok: true, quote} with the price broken down, or {ok: false, reason, field}.
   */
  quote(request) {
    const room = ROOMS.find((candidate) => candidate.id === request?.roomId);
    if (!room) {
      return { ok: false, reason: "Choose one of the inn's six rooms.", field: "roomId" };
    }
    const checkIn = request.checkIn;
    if (!parseIsoDate(checkIn)) {
      return { ok: false, reason: "Give the first night as YYYY-MM-DD.", field: "checkIn" };
    }
    const offset = this.daysFromToday(checkIn);
    if (offset < 1) {
      return {
        ok: false,
        reason: `The website holds rooms from tomorrow, ${longDate(this.firstNight())}. For today, call the inn on +81 75 000 0000.`,
        field: "checkIn",
      };
    }
    if (offset > BOOKING_WINDOW_DAYS) {
      return {
        ok: false,
        reason: `The website holds rooms up to ${longDate(this.lastNight())}. For a later date, call the inn.`,
        field: "checkIn",
      };
    }
    const nights = Number(request.nights);
    if (!Number.isInteger(nights) || nights < 1 || nights > MAX_NIGHTS) {
      return { ok: false, reason: `A stay is 1 to ${MAX_NIGHTS} nights.`, field: "nights" };
    }
    const guests = Number(request.guests);
    if (!Number.isInteger(guests) || guests < 1) {
      return { ok: false, reason: "At least one guest sleeps here.", field: "guests" };
    }
    if (guests > room.sleeps) {
      return {
        ok: false,
        reason: `The ${room.name} room sleeps ${room.sleeps}. For ${guests} guests, one of the larger rooms fits.`,
        field: "guests",
      };
    }
    const takenNight = this.firstTakenNight(room.id, checkIn, nights);
    if (takenNight) {
      return {
        ok: false,
        reason: `The ${room.name} room is taken on ${longDate(takenNight)}.`,
        field: "checkIn",
      };
    }
    const dinner = Boolean(request.dinner);
    if (dinner) {
      const daysAhead = this.daysFromToday(checkIn);
      if (daysAhead < DINNER_NOTICE_DAYS) {
        return {
          ok: false,
          reason: `Dinner needs ${DINNER_NOTICE_DAYS} days' notice. The first night it can be served is ${longDate(addDays(this.today(), DINNER_NOTICE_DAYS))}.`,
          field: "dinner",
        };
      }
    }
    const breakfast = Boolean(request.breakfast);
    const stayNights = this.stayNights(checkIn, nights);
    const weekendNights = stayNights.filter((date) => this.isWeekendNight(date));
    const longStay = nights >= 3;
    const roomNightly = room.perNight - (longStay ? LONG_STAY_DISCOUNT : 0);
    const roomTotal = roomNightly * nights;
    const weekendTotal = WEEKEND_SURCHARGE * weekendNights.length;
    const breakfastTotal = breakfast ? MEALS.breakfast * guests * nights : 0;
    const dinnerTotal = dinner ? MEALS.dinner * guests * nights : 0;
    const total = roomTotal + weekendTotal + breakfastTotal + dinnerTotal;
    return {
      ok: true,
      quote: {
        roomId: room.id,
        roomName: room.name,
        checkIn: checkIn,
        checkInLong: longDate(checkIn),
        checkOut: addDays(checkIn, nights),
        checkOutLong: longDate(addDays(checkIn, nights)),
        nights: nights,
        nightsList: stayNights,
        guests: guests,
        breakfast: breakfast,
        dinner: dinner,
        roomPerNight: room.perNight,
        roomNightly: roomNightly,
        longStayDiscount: longStay ? LONG_STAY_DISCOUNT : 0,
        roomTotal: roomTotal,
        weekendNights: weekendNights,
        weekendNightsLong: weekendNights.map(longDate),
        weekendSurcharge: WEEKEND_SURCHARGE,
        weekendTotal: weekendTotal,
        breakfastTotal: breakfastTotal,
        dinnerTotal: dinnerTotal,
        total: total,
        totalText: yen(total),
        paidAtInn: true,
      },
    };
  }

  /**
   * What the agent and the page get when they ask what is free: each room that fits the
   * party, with its price for the whole stay, and the restrictions the visitor should
   * hear before choosing.
   *
   * :param request: {checkIn, nights, guests, breakfast, dinner}.
   * :return: {ok: true, ...} or {ok: false, reason}.
   */
  checkAvailability(request) {
    const checkIn = request?.checkIn;
    const nights = Number(request?.nights ?? 1);
    const guests = Number(request?.guests ?? 1);
    if (!parseIsoDate(checkIn)) {
      return { ok: false, reason: "Give the first night as YYYY-MM-DD.", field: "checkIn" };
    }
    if (!Number.isInteger(nights) || nights < 1 || nights > MAX_NIGHTS) {
      return { ok: false, reason: `A stay is 1 to ${MAX_NIGHTS} nights.`, field: "nights" };
    }
    if (!Number.isInteger(guests) || guests < 1) {
      return { ok: false, reason: "At least one guest sleeps here.", field: "guests" };
    }
    const offset = this.daysFromToday(checkIn);
    const window = this.window();
    const rooms = [];
    const tooSmall = [];
    const taken = [];
    for (const room of ROOMS) {
      if (guests > room.sleeps) {
        tooSmall.push(`${room.name} (sleeps ${room.sleeps})`);
        continue;
      }
      const quote = this.quote({
        roomId: room.id,
        checkIn: checkIn,
        nights: nights,
        guests: guests,
        breakfast: request.breakfast,
        dinner: request.dinner,
      });
      if (!quote.ok) {
        taken.push({ roomId: room.id, roomName: room.name, why: quote.reason });
        continue;
      }
      rooms.push({
        roomId: room.id,
        roomName: room.name,
        sleeps: room.sleeps,
        mats: room.mats,
        tub: room.tub,
        view: room.view,
        total: quote.quote.total,
        totalText: quote.quote.totalText,
        perNightText: yen(quote.quote.roomNightly),
        weekendNightsLong: quote.quote.weekendNightsLong,
        longStayDiscountText: quote.quote.longStayDiscount ? `${yen(LONG_STAY_DISCOUNT)} off each night` : "",
      });
    }
    return {
      ok: true,
      checkIn: checkIn,
      checkInLong: longDate(checkIn),
      checkOut: addDays(checkIn, nights),
      checkOutLong: longDate(addDays(checkIn, nights)),
      nights: nights,
      guests: guests,
      breakfast: Boolean(request.breakfast),
      dinner: Boolean(request.dinner),
      window: window,
      daysAhead: offset,
      dinnerLastNight: addDays(this.today(), DINNER_NOTICE_DAYS - 1),
      dinnerAvailable: nights > 0 && offset >= DINNER_NOTICE_DAYS,
      rooms: rooms,
      roomsTooSmall: tooSmall,
      roomsTaken: taken,
      note:
        rooms.length === 0
          ? "Nothing free for that party and those dates. Another room or another date may work."
          : "Prices are for the room for the whole stay, breakfast and dinner per guest per night, and are paid at the inn. A hold lasts 24 hours and is not a confirmation.",
    };
  }

  /**
   * Say why an arrival time cannot be held, in the words the page and the agent both
   * show. Nothing is checked here about the date.
   *
   * :param arrivalTime: The time as HH:MM.
   * :return: A refusal {ok: false, reason, field}, or null when the time is fine.
   */
  arrivalRefusal(arrivalTime) {
    const time = String(arrivalTime ?? "").trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      return { ok: false, reason: "Give the arrival time as HH:MM, such as 17:30.", field: "arrivalTime" };
    }
    if (time < FIRST_ARRIVAL || time > LAST_ARRIVAL) {
      return {
        ok: false,
        reason: `Check-in is ${FIRST_ARRIVAL}-${LATE_ARRIVAL_AFTER}, and the door is locked at ${LAST_ARRIVAL}. Call the inn about arriving outside those hours.`,
        field: "arrivalTime",
      };
    }
    return null;
  }

  /**
   * Say why a name cannot go in the book.
   *
   * :param name: The name the room is for.
   * :return: A refusal {ok: false, reason, field}, or null when the name is fine.
   */
  nameRefusal(name) {
    const trimmed = String(name ?? "").trim();
    if (trimmed.length < 2) {
      return { ok: false, reason: "Give the name the room is for, at least two letters.", field: "guestName" };
    }
    if (trimmed.length > 80) {
      return { ok: false, reason: "That name is longer than this book takes (80 letters).", field: "guestName" };
    }
    return null;
  }

  /**
   * The words for a total the guest agreed to that no longer matches the inn's price.
   * The page's dialog check and place_hold itself use this one string, so a refusal a
   * visitor hears twice is worded the same way.
   *
   * :param expectedTotal: The total the guest saw, in yen.
   * :param quote: The inn's current quote.
   * :return: The refusal's reason.
   */
  priceMismatchReason(expectedTotal, quote) {
    return `The price for that stay is now ${quote.totalText}, not ${yen(expectedTotal)}. Nothing was held. Show the visitor the new price and ask again.`;
  }

  /**
   * Place a hold. This changes the hold book, so the caller must have the visitor's yes:
   * the runtime opens the confirmation dialog before this runs.
   *
   * :param request: {roomId, checkIn, nights, guests, breakfast, dinner, arrivalTime,
   *   guestName, notes, expectedTotal}.
   * :return: {ok: true, hold, receipt} or {ok: false, reason, field}.
   */
  placeHold(request) {
    const nameRefusal = this.nameRefusal(request?.guestName);
    if (nameRefusal) {
      return nameRefusal;
    }
    const name = String(request?.guestName ?? "").trim();
    const arrivalRefusal = this.arrivalRefusal(request?.arrivalTime);
    if (arrivalRefusal) {
      return arrivalRefusal;
    }
    const arrivalTime = String(request?.arrivalTime ?? "").trim();
    const notes = String(request?.notes ?? "").trim();
    if (notes.length > 280) {
      return { ok: false, reason: "Keep the note to 280 characters.", field: "notes" };
    }
    const quote = this.quote(request);
    if (!quote.ok) {
      return quote;
    }
    const expectedTotal = Number(request?.expectedTotal);
    if (request?.expectedTotal !== undefined && expectedTotal !== quote.quote.total) {
      return {
        ok: false,
        reason: this.priceMismatchReason(expectedTotal, quote.quote),
        field: "expectedTotal",
      };
    }
    const createdAt = this.now();
    const expiresAt = new Date(createdAt.getTime() + HOLD_HOURS * 3600000);
    const holds = this.holds();
    this.idSeed = (this.idSeed + 1) % 10000;
    const hold = {
      id: this.makeHoldId(holds.length + this.idSeed),
      roomId: quote.quote.roomId,
      roomName: quote.quote.roomName,
      checkIn: quote.quote.checkIn,
      checkInLong: quote.quote.checkInLong,
      checkOut: quote.quote.checkOut,
      checkOutLong: quote.quote.checkOutLong,
      nights: quote.quote.nights,
      guests: quote.quote.guests,
      breakfast: quote.quote.breakfast,
      dinner: quote.quote.dinner,
      arrivalTime: arrivalTime,
      lateArrival: arrivalTime > LATE_ARRIVAL_AFTER,
      guestName: name,
      notes: notes,
      total: quote.quote.total,
      totalText: quote.quote.totalText,
      breakdown: {
        roomTotal: quote.quote.roomTotal,
        weekendTotal: quote.quote.weekendTotal,
        breakfastTotal: quote.quote.breakfastTotal,
        dinnerTotal: quote.quote.dinnerTotal,
      },
      status: "pending",
      createdAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      extras: [],
      ownerNote: "",
      decidedAt: null,
    };
    holds.push(hold);
    this.saveHolds(holds);
    return { ok: true, hold: this.present(hold), receipt: this.receipt(hold) };
  }

  /**
   * Make a short hold code a person can read out on the phone.
   *
   * :param seed: A number that makes the code differ between holds.
   * :return: For example "KM-4K7Q".
   */
  makeHoldId(seed) {
    const letters = "ACDEFGHJKLMNPQRTUVWXY34679";
    let value = Math.abs(Math.floor(seed * 7919 + this.now().getTime() / 1000)) % 1048576;
    let code = "";
    for (let index = 0; index < 4; index += 1) {
      code += letters[value % letters.length];
      value = Math.floor(value / letters.length);
    }
    return `KM-${code}`;
  }

  /**
   * Find one hold.
   *
   * :param holdId: The hold's code.
   * :return: The hold record, or null.
   */
  find(holdId) {
    const wanted = String(holdId ?? "").trim().toUpperCase();
    return this.holds().find((hold) => hold.id.toUpperCase() === wanted) || null;
  }

  /**
   * Update one hold in the book.
   *
   * :param holdId: The hold's code.
   * :param change: A function that changes the hold in place.
   * :return: The changed hold, or null when there is no such hold.
   */
  update(holdId, change) {
    const holds = this.holds();
    const hold = holds.find((candidate) => candidate.id.toUpperCase() === String(holdId).trim().toUpperCase());
    if (!hold) {
      return null;
    }
    change(hold);
    this.saveHolds(holds);
    return hold;
  }

  /**
   * Show one hold to the visitor or the owner, with its status worked out from the clock.
   *
   * :param hold: A hold record.
   * :return: The hold as plain data, without the internal fields.
   */
  present(hold) {
    return {
      id: hold.id,
      roomId: hold.roomId,
      roomName: hold.roomName,
      checkIn: hold.checkIn,
      checkInLong: hold.checkInLong,
      checkOut: hold.checkOut,
      checkOutLong: hold.checkOutLong,
      nights: hold.nights,
      guests: hold.guests,
      breakfast: hold.breakfast,
      dinner: hold.dinner,
      arrivalTime: hold.arrivalTime,
      lateArrival: hold.lateArrival,
      guestName: hold.guestName,
      notes: hold.notes,
      total: hold.total,
      totalText: hold.totalText,
      status: this.statusOf(hold),
      createdAt: hold.createdAt,
      expiresAt: hold.expiresAt,
      expiresInHours: Math.max(0, Math.round((Date.parse(hold.expiresAt) - this.now().getTime()) / 3600000)),
      extras: hold.extras,
      ownerNote: hold.ownerNote,
      decidedAt: hold.decidedAt,
    };
  }

  /**
   * Read one hold back, for the guest or their agent.
   *
   * :param holdId: The hold's code.
   * :return: {ok: true, hold} or {ok: false, reason}.
   */
  getHold(holdId) {
    const hold = this.find(holdId);
    if (!hold) {
      return { ok: false, reason: `No hold with the code ${holdId} is in this browser. Holds live in the browser that made them.` };
    }
    return { ok: true, hold: this.present(hold) };
  }

  /**
   * Cancel a hold that is still pending. A confirmed stay is the owner's to cancel.
   *
   * :param holdId: The hold's code.
   * :param why: Optional words for the owner.
   * :return: {ok: true, hold} or {ok: false, reason}.
   */
  cancelHold(holdId, why = "") {
    const hold = this.find(holdId);
    if (!hold) {
      return { ok: false, reason: `No hold with the code ${holdId} is in this browser.` };
    }
    const status = this.statusOf(hold);
    if (status === "cancelled") {
      return { ok: false, reason: `The hold ${hold.id} is already cancelled. Nothing changed.` };
    }
    if (status === "expired") {
      return { ok: false, reason: `The hold ${hold.id} ran out at ${hold.expiresAt}. The room went back on sale by itself.` };
    }
    if (status === "confirmed") {
      return {
        ok: false,
        reason: `The inn has confirmed ${hold.id}, so only the inn can cancel it. Call +81 75 000 0000.`,
      };
    }
    if (status === "declined") {
      return { ok: false, reason: `The inn declined ${hold.id}. Nothing to cancel.` };
    }
    const changed = this.update(hold.id, (record) => {
      record.status = "cancelled";
      record.decidedAt = this.now().toISOString();
      record.ownerNote = String(why).slice(0, 200);
    });
    return { ok: true, hold: this.present(changed) };
  }

  /**
   * Keep a partner site's answer with the hold, so the receipt a person reads shows it.
   *
   * :param holdId: The hold's code.
   * :param kind: "pickup" or "bath".
   * :param text: What the partner answered, short.
   * :return: {ok: true, hold} or {ok: false, reason}.
   */
  recordPartnerAnswer(holdId, kind, text) {
    const hold = this.find(holdId);
    if (!hold) {
      return { ok: false, reason: `No hold with the code ${holdId} is in this browser.` };
    }
    if (!["pickup", "bath"].includes(kind)) {
      return { ok: false, reason: 'Kind is "pickup" for the lane taxi or "bath" for the bath house.', field: "kind" };
    }
    const answer = String(text ?? "").trim();
    if (answer.length < 2) {
      return { ok: false, reason: "Give the partner's answer as the visitor would read it.", field: "text" };
    }
    if (answer.length > 300) {
      return { ok: false, reason: "Keep the partner's answer to 300 characters.", field: "text" };
    }
    const changed = this.update(hold.id, (record) => {
      record.extras = record.extras.filter((extra) => extra.kind !== kind);
      record.extras.push({ kind: kind, text: answer, at: this.now().toISOString() });
    });
    return { ok: true, hold: this.present(changed) };
  }

  /**
   * Add a special request the owner must see, such as an allergy.
   *
   * :param holdId: The hold's code.
   * :param note: What the guest needs.
   * :return: {ok: true, hold} or {ok: false, reason}.
   */
  noteSpecialRequest(holdId, note) {
    const hold = this.find(holdId);
    if (!hold) {
      return { ok: false, reason: `No hold with the code ${holdId} is in this browser.` };
    }
    const text = String(note ?? "").trim();
    if (text.length < 2) {
      return { ok: false, reason: "Say what the owner should know, in a few words.", field: "note" };
    }
    if (text.length > 280) {
      return { ok: false, reason: "Keep the note to 280 characters.", field: "note" };
    }
    const changed = this.update(hold.id, (record) => {
      record.notes = record.notes ? `${record.notes} | ${text}` : text;
    });
    return { ok: true, hold: this.present(changed) };
  }

  /**
   * Confirm a hold. Only the owner's front desk page calls this: it is not an action any
   * agent gets, on purpose.
   *
   * :param holdId: The hold's code.
   * :return: {ok: true, hold} or {ok: false, reason}.
   */
  confirmHold(holdId) {
    const hold = this.find(holdId);
    if (!hold) {
      return { ok: false, reason: `No hold with the code ${holdId}.` };
    }
    const status = this.statusOf(hold);
    if (status === "confirmed") {
      return { ok: false, reason: `${hold.id} is already confirmed.` };
    }
    if (status !== "pending") {
      return { ok: false, reason: `${hold.id} is ${status}, so it cannot be confirmed.` };
    }
    const changed = this.update(hold.id, (record) => {
      record.status = "confirmed";
      record.decidedAt = this.now().toISOString();
    });
    return { ok: true, hold: this.present(changed) };
  }

  /**
   * Decline a hold, with optional words for the guest.
   *
   * :param holdId: The hold's code.
   * :param reason: Why, short.
   * :return: {ok: true, hold} or {ok: false, reason}.
   */
  declineHold(holdId, reason = "") {
    const hold = this.find(holdId);
    if (!hold) {
      return { ok: false, reason: `No hold with the code ${holdId}.` };
    }
    const status = this.statusOf(hold);
    if (status !== "pending") {
      return { ok: false, reason: `${hold.id} is ${status}, so it cannot be declined.` };
    }
    const changed = this.update(hold.id, (record) => {
      record.status = "declined";
      record.decidedAt = this.now().toISOString();
      record.ownerNote = String(reason).slice(0, 200);
    });
    return { ok: true, hold: this.present(changed) };
  }

  /**
   * List every hold in the book, newest first, as the owner's front desk shows them.
   *
   * :return: A list of presented holds.
   */
  listHolds() {
    return this.holds()
      .map((hold) => this.present(hold))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  /**
   * Write the receipt a person reads, and can hand to their agent.
   *
   * :param hold: A hold record.
   * :return: The receipt as plain text.
   */
  receipt(hold) {
    const shown = this.present(hold);
    const lines = [
      `KOMICHI RYOKAN — 24-hour hold ${shown.id}`,
      `Status: ${shown.status.toUpperCase()}${shown.status === "pending" ? " (waiting for the owner)" : ""}`,
      "",
      `Room: ${shown.roomName} (${ROOMS.find((room) => room.id === shown.roomId)?.mats} mats, sleeps ${ROOMS.find((room) => room.id === shown.roomId)?.sleeps})`,
      `Stay: ${shown.checkInLong} to ${shown.checkOutLong} (${shown.nights} night${shown.nights === 1 ? "" : "s"})`,
      `Guests: ${shown.guests}`,
      `Meals: ${[shown.breakfast ? "breakfast" : null, shown.dinner ? "dinner" : null].filter(Boolean).join(" and ") || "none"}`,
      `Arrival: ${shown.arrivalTime}${shown.lateArrival ? " (late arrival, the owner must agree)" : ""}`,
      `Price for the stay: ${shown.totalText}, paid at the inn. This website took no money.`,
      shown.notes ? `Note for the owner: ${shown.notes}` : null,
      ...shown.extras.map((extra) => `${extra.kind === "pickup" ? "Lane taxi" : "Bath house"}: ${extra.text}`),
      "",
      `Held for 24 hours, until ${moment(shown.expiresAt)} in the reader's own time.`,
      shown.ownerNote ? `Message from the inn: ${shown.ownerNote}` : null,
      "",
      ...this.closingLines(shown),
      "Contact: front desk +81 75 000 0000, or the owner's inbox on this site.",
    ];
    return lines.filter((line) => line !== null).join("\n");
  }

  /**
   * The last lines of a receipt, which depend on what the owner has done with it.
   *
   * :param shown: A presented hold.
   * :return: The closing lines.
   */
  closingLines(shown) {
    if (shown.status === "confirmed") {
      return [
        "CONFIRMED BY THE OWNER. Show this receipt at check-in; you pay at the inn on the day.",
        "If your plans change, call the inn: a confirmed stay is theirs to cancel.",
      ];
    }
    if (shown.status === "declined") {
      return [
        "The owner declined this hold, so no room is kept for you.",
        shown.ownerNote ? "" : "Ask the inn about another date, or another room.",
      ];
    }
    if (shown.status === "cancelled") {
      return ["You cancelled this hold, so the room went back on sale. Nothing is owed."];
    }
    if (shown.status === "expired") {
      return [
        `The 24 hours passed on ${moment(shown.expiresAt)}, so this hold ended by itself and the room went back on sale.`,
      ];
    }
    return [
      "Not a confirmation. The owner confirms or declines at the front desk; if the 24 hours pass, the hold ends by itself.",
    ];
  }

  /**
   * Everything the page's read action returns: the rooms, the prices, the rules, the
   * calendar window and this browser's holds. It leaves out other guests' records.
   *
   * :return: The inn as plain data.
   */
  getState() {
    const window = this.window();
    const holds = this.holds().map((hold) => this.present(hold));
    return {
      inn: {
        name: "Komichi Ryokan",
        fictional: true,
        rooms: ROOMS.map((room) => ({
          roomId: room.id,
          name: room.name,
          japanese: room.japanese,
          mats: room.mats,
          sleeps: room.sleeps,
          perNight: room.perNight,
          perNightText: yen(room.perNight),
          tub: room.tub,
          view: room.view,
        })),
        meals: {
          breakfastPerGuestNight: MEALS.breakfast,
          breakfastText: `${yen(MEALS.breakfast)} per guest per night`,
          dinnerPerGuestNight: MEALS.dinner,
          dinnerText: `${yen(MEALS.dinner)} per guest per night`,
          dinnerNoticeDays: DINNER_NOTICE_DAYS,
        },
        pricing: {
          weekendSurchargeText: `${yen(WEEKEND_SURCHARGE)} per room for a Friday or a Saturday night`,
          longStayText: `${yen(LONG_STAY_DISCOUNT)} off each night from the third night`,
          payment: "not taken on this site; paid at the inn",
        },
        rules: HOUSE_RULES,
        cannot: CANNOT,
        address: "3 Komichi Lane, off the mountain road, Takayama",
        phone: "+81 75 000 0000",
        arrivalWindow: `${FIRST_ARRIVAL}-${LATE_ARRIVAL_AFTER}, later by agreement with the owner`,
        checkOut: "10:00",
      },
      window: window,
      days: this.calendarStrip(14),
      holds: holds,
      holdHours: HOLD_HOURS,
    };
  }

  /**
   * The next few days with how many rooms are free, for the strip under the rooms.
   *
   * :param days: How many days to show, starting today.
   * :return: A list of {date, dateLong, weekday, free, total}.
   */
  calendarStrip(days) {
    const strip = [];
    for (let offset = 0; offset < days; offset += 1) {
      const date = addDays(this.today(), offset);
      const taken = this.takenRooms(date).length;
      strip.push({
        date: date,
        dateLong: longDate(date),
        weekday: WEEKDAYS[parseIsoDate(date).getDay()],
        dayOfMonth: parseIsoDate(date).getDate(),
        free: ROOMS.length - taken,
        total: ROOMS.length,
        weekend: this.isWeekendNight(date),
      });
    }
    return strip;
  }

  /**
   * The house rules and what the inn cannot do.
   *
   * :return: The rules and the limits, as plain data.
   */
  houseRules() {
    return {
      inn: "Komichi Ryokan, six rooms, fictional inn built for the Open Agentic Web Challenge",
      window: this.window(),
      rules: HOUSE_RULES,
      cannot: CANNOT,
      contact: { phone: "+81 75 000 0000", frontDesk: "frontdesk.html", taxi: "the lane taxi site", bath: "the bath house site" },
    };
  }
}

export default Inn;
