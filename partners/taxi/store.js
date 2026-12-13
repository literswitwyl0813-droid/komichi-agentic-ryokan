// Komichi Lane Taxi — one car, one driver, and the rules of a very small business.
//
// No DOM here: the page, the actions and the bridge all use this module, and so do the
// tests. What this site shares with other agent sites is what its own page already
// shows: whether the car is free at a time, and what the ride costs.

/** The car and the person who drives it. */
export const CAR = {
  name: "Komi",
  driver: "Sōta Mori",
  seats: 4,
  largeBags: 2,
  firstPickup: "06:00",
  lastPickup: "22:10",
};

/** The rides this car takes, with the day fare in yen. */
export const ROUTES = [
  { id: "station", label: "Takayama station to Komichi lane", day: 1800, night: 2200, minutes: 9 },
  { id: "furukawa", label: "Komichi lane to Hida-Furukawa", day: 4500, night: 4500, minutes: 24 },
  { id: "airport", label: "Toyama airport to Komichi lane", day: 12000, night: 12000, minutes: 75 },
];

/** The car is already out at these times, every day. */
const DAILY_RUNS = {
  "07:10": "the school run down the valley",
  "18:40": "the dinner run to the station",
};

/** What this one car cannot do. */
export const CANNOT = [
  "run two rides at once: there is one car",
  "take more than four passengers, or more than two large bags",
  "fit a child seat, skis or a bicycle",
  "wait more than five minutes at a pickup",
  "book more than a week ahead",
  "take a ride that starts before 06:00 or after 22:10",
  "take payment on this site; the driver takes cash or a card in the car",
];

/** The house rules, in the driver's words. */
export const RULES = [
  { topic: "One car", rule: "There is one car and one driver. If it is out, it is out; the site says so rather than taking a booking it cannot keep." },
  { topic: "Evening fare", rule: "A ride that starts at 21:00 or later costs ¥400 more, because the driver has to come back out." },
  { topic: "Waiting", rule: "The driver waits five minutes at a pickup and no longer: the lane is too narrow to stand in." },
  { topic: "Luggage", rule: "Two large bags fit in the back. Skis, bicycles and a third bag do not." },
  { topic: "Payment", rule: "Cash or card in the car. This site takes no money and holds nothing." },
];

/**
 * The taxi's data and its one rule book.
 */
export class Taxi {
  /**
   * Build the taxi.
   *
   * :param options: Optional {now}. `now` returns a Date and defaults to the clock.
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
   * The last date the site takes a request for.
   *
   * :return: The date, a week out.
   */
  lastDate() {
    const date = this.now();
    date.setDate(date.getDate() + 7);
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
   * Whether the car is out, and why.
   *
   * :param date: The pickup date.
   * @param time: The pickup time as HH:MM.
   * :return: {busy: true, why} or {busy: false}.
   */
  carStatus(date, time) {
    if (DAILY_RUNS[time]) {
      return { busy: true, why: DAILY_RUNS[time] };
    }
    // Every third day the car is in the workshop before nine.
    const dayNumber = this.daysAhead(date);
    if (dayNumber % 3 === 1 && time < "09:00") {
      return { busy: true, why: "the car is in the workshop until nine" };
    }
    return { busy: false };
  }

  /**
   * Price one ride.
   *
   * :param request: {routeId}.
   * @param time: The pickup time as HH:MM.
   * :return: {ok: true, fare, fareText, route} or {ok: false, reason}.
   */
  fare(request, time) {
    const route = ROUTES.find((candidate) => candidate.id === request?.routeId);
    if (!route) {
      return { ok: false, reason: "Choose one of the three rides this car takes.", field: "routeId" };
    }
    const night = String(time) >= "21:00";
    const amount = night ? route.night : route.day;
    return {
      ok: true,
      fare: amount,
      fareText: `¥${amount.toLocaleString("en-US")}`,
      night: night && route.night !== route.day,
      route: route,
      minutes: route.minutes,
    };
  }

  /**
   * Answer the one question the inn's assistant asks: is the car free, and what does it
   * cost?
   *
   * :param request: {date, time, routeId}.
   * :return: {ok: true, ...} or {ok: false, reason}.
   */
  checkPickup(request) {
    const date = String(request?.date ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return { ok: false, reason: "Give the date as YYYY-MM-DD.", field: "date" };
    }
    const ahead = this.daysAhead(date);
    if (Number.isNaN(ahead) || ahead < 0) {
      return { ok: false, reason: "The car does not take a pickup for a day that has passed.", field: "date" };
    }
    if (ahead > 7) {
      return { ok: false, reason: `The car takes pickups up to ${this.lastDate()}, a week ahead. Call again nearer the day.`, field: "date" };
    }
    const time = String(request?.time ?? "");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      return { ok: false, reason: "Give the pickup time as HH:MM, such as 21:40.", field: "time" };
    }
    if (time < CAR.firstPickup || time > CAR.lastPickup) {
      return { ok: false, reason: `The car runs from ${CAR.firstPickup} to ${CAR.lastPickup}. Outside that, it does not go.`, field: "time" };
    }
    const priced = this.fare(request, time);
    if (!priced.ok) {
      return priced;
    }
    const status = this.carStatus(date, time);
    if (status.busy) {
      return {
        ok: true,
        available: false,
        date: date,
        time: time,
        route: priced.route.label,
        why: status.why,
        note: `${CAR.name} is out on ${status.why} at ${time}. Another time, or the inn's own front desk, may help.`,
      };
    }
    return {
      ok: true,
      available: true,
      date: date,
      time: time,
      route: priced.route.label,
      minutes: priced.minutes,
      fare: priced.fare,
      fareText: priced.fareText,
      nightSurcharge: priced.night,
      note: `${CAR.name} can take it: ${priced.route.label}, about ${priced.minutes} minutes, ${priced.fareText}${priced.night ? " (evening fare)" : ""}. The driver takes cash or card in the car; this site holds nothing.`,
    };
  }

  /**
   * What the page and the agent read.
   *
   * :return: The taxi as plain data.
   */
  state() {
    return {
      taxi: {
        name: "Komichi Lane Taxi",
        car: CAR,
        routes: ROUTES.map((route) => ({
          routeId: route.id,
          label: route.label,
          dayFare: route.day,
          dayFareText: `¥${route.day.toLocaleString("en-US")}`,
          nightFare: route.night,
          minutes: route.minutes,
        })),
        rules: RULES,
        cannot: CANNOT,
        phone: "+81 75 000 0001",
      },
      today: this.today(),
      lastDate: this.lastDate(),
      busyTimes: Object.keys(DAILY_RUNS),
    };
  }
}

export default Taxi;
