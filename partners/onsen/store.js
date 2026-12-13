// Komichi Lane Bath House — two private cypress baths by the hour.
//
// The bath house exists on this lane for the guests the inn's shared bath cannot take:
// guests with tattoos, families who want the water to themselves, and anyone who would
// rather not talk. Its one question is whether a bath is free at an hour, and its answer
// is public, so its bridge shares it.

/** The two private baths. */
export const BATHS = [
  { id: "hinoki", name: "Hinoki", japanese: "檜", seats: 4, perHour: 2500, note: "Cypress, indoors, with a small window onto the lane." },
  { id: "take", name: "Take", japanese: "竹", seats: 2, perHour: 2000, note: "Bamboo, half outdoors, the smaller of the two." },
];

/** The hours the baths are sold in, each an hour long. */
export const SLOTS = ["16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"];

/** The shared bath, which is not sold and takes no booking. */
export const SHARED_BATH = {
  hours: "16:00-22:00, last entry 21:30",
  price: "free for guests of the inn",
  rule: "Guests with tattoos are asked not to use the shared bath; the two private baths here are for them.",
};

/** Slots already taken, every day, by the same two regulars. */
const STANDING_BOOKINGS = {
  hinoki: ["18:00"],
  take: ["20:00"],
};

/** What this bath house cannot do. */
export const CANNOT = [
  "book a bath: this site says what is free, and the keeper takes the booking at the door or on the phone",
  "take payment on this site",
  "sell a slot shorter or longer than an hour",
  "take more guests than the bath seats",
  "open before 16:00 or after 23:00",
  "take a booking more than two weeks ahead",
];

/** The keeper's rules. */
export const RULES = [
  { topic: "One hour", rule: "A slot is one hour, from the hour you book. The water is drawn fresh for each slot." },
  { topic: "Tattoos", rule: "The private baths have no rule about tattoos. The shared bath next door does, so guests with tattoos are welcome here." },
  { topic: "Children", rule: "Children are welcome with an adult. The Take bath is shallow enough for a five-year-old." },
  { topic: "Payment", rule: "Cash or card at the door. This site takes no money and holds no slot." },
  { topic: "Quiet", rule: "The lane is quiet after 22:00, so the 22:00 slot is drawn with the window shut." },
];

/**
 * The bath house's data and its one rule book.
 */
export class BathHouse {
  /**
   * Build the bath house.
   *
   * :param options: Optional {now}.
   */
  constructor(options = {}) {
    this.now = options.now || (() => new Date());
  }

  /**
   * Today, as YYYY-MM-DD.
   *
   * :return: The date.
   */
  today() {
    const date = this.now();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  /**
   * The last date a slot can be asked about.
   *
   * :return: The date, two weeks out.
   */
  lastDate() {
    const date = this.now();
    date.setDate(date.getDate() + 14);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  /**
   * How many days after today a date is.
   *
   * :param iso: The date.
   * :return: The difference in days.
   */
  daysAhead(iso) {
    const [year, month, day] = String(iso).split("-").map(Number);
    const target = new Date(year, month - 1, day);
    const start = new Date(this.now().getFullYear(), this.now().getMonth(), this.now().getDate());
    return Math.round((target.getTime() - start.getTime()) / 86400000);
  }

  /**
   * Say whether one bath is free at an hour, and why not when it is not.
   *
   * :param request: {date, time, bathId, guests}.
   * :return: {ok: true, available, ...} or {ok: false, reason}.
   */
  checkSlot(request) {
    const date = String(request?.date ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return { ok: false, reason: "Give the date as YYYY-MM-DD.", field: "date" };
    }
    const ahead = this.daysAhead(date);
    if (Number.isNaN(ahead) || ahead < 0) {
      return { ok: false, reason: "That day has gone. The baths answer for today and the two weeks after.", field: "date" };
    }
    if (ahead > 14) {
      return { ok: false, reason: `The keeper takes slots up to ${this.lastDate()}, two weeks ahead.`, field: "date" };
    }
    const time = String(request?.time ?? "");
    if (!SLOTS.includes(time)) {
      return { ok: false, reason: `A slot starts on the hour, from ${SLOTS[0]} to ${SLOTS[SLOTS.length - 1]}.`, field: "time" };
    }
    const bath = BATHS.find((candidate) => candidate.id === request?.bathId);
    if (!bath) {
      return { ok: false, reason: "Choose one of the two private baths: hinoki or take.", field: "bathId" };
    }
    const guests = Number(request?.guests ?? 1);
    if (!Number.isInteger(guests) || guests < 1) {
      return { ok: false, reason: "At least one guest takes a bath.", field: "guests" };
    }
    if (guests > bath.seats) {
      return { ok: false, reason: `The ${bath.name} bath seats ${bath.seats}. The other bath may fit your party.`, field: "guests" };
    }
    const price = bath.perHour;
    // The keeper's standing bookings, and every fourth day a boiler service, are the
    // only reasons a slot is ever gone in this demo.
    if ((STANDING_BOOKINGS[bath.id] || []).includes(time)) {
      return {
        ok: true,
        available: false,
        bathId: bath.id,
        bathName: bath.name,
        date: date,
        time: time,
        why: "a standing booking",
        note: `${bath.name} is taken by a standing booking at ${time} every day.`,
      };
    }
    if (ahead % 4 === 2 && time === "16:00") {
      return {
        ok: true,
        available: false,
        bathId: bath.id,
        bathName: bath.name,
        date: date,
        time: time,
        why: "the boiler is serviced",
        note: `On ${date} the boiler is serviced until 17:00, so the 16:00 slot is not sold.`,
      };
    }
    return {
      ok: true,
      available: true,
      bathId: bath.id,
      bathName: bath.name,
      date: date,
      time: time,
      guests: guests,
      price: price,
      priceText: `¥${price.toLocaleString("en-US")}`,
      note: `${bath.name} is free at ${time} on ${date}: one hour, up to ${bath.seats} guests, ¥${price.toLocaleString("en-US")}. Cash or card at the door; this site holds nothing.`,
    };
  }

  /**
   * What the page and the agent read.
   *
   * :return: The bath house as plain data.
   */
  state() {
    return {
      bathHouse: {
        name: "Komichi Lane Bath House",
        keeper: "Mika Endo",
        baths: BATHS.map((bath) => ({
          bathId: bath.id,
          name: bath.name,
          seats: bath.seats,
          perHour: bath.perHour,
          perHourText: `¥${bath.perHour.toLocaleString("en-US")}`,
          note: bath.note,
        })),
        slots: SLOTS,
        sharedBath: SHARED_BATH,
        rules: RULES,
        cannot: CANNOT,
        phone: "+81 75 000 0002",
      },
      today: this.today(),
      lastDate: this.lastDate(),
    };
  }
}

export default BathHouse;
