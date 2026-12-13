// The inn's operations, as actions the agents can call.
//
// agent-manifest.json loads this module through "actions.module", and only the names in
// "actions.agentTools" become model tools, called website_<name>. Each one wraps the same
// method the page's own form and buttons call (script.js → store.js), so the assistant
// and a visitor with no key follow one set of rules.
//
// Operations refuse bad input by returning {ok: false, reason, field} and change nothing.
// Only an unexpected failure throws, which the runtime reports as an unknown outcome.

import { App } from "./script.js";
import { ROOMS } from "./store.js";

/**
 * Describes the inn's operations as agent tools.
 */
class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.innStateAction());
    actions.register(SiteActions.availabilityAction());
    actions.register(SiteActions.houseRulesAction());
    actions.register(SiteActions.getHoldAction());
    actions.register(SiteActions.placeHoldAction());
    actions.register(SiteActions.cancelHoldAction());
    actions.register(SiteActions.partnerAnswerAction());
    actions.register(SiteActions.specialRequestAction());
  }

  /**
   * The rooms, prices, rules, bookable dates and this browser's holds.
   *
   * :return: The action definition.
   */
  static innStateAction() {
    return {
      name: "get_inn_state",
      description:
        "Read the inn's six rooms with their prices and how many guests each sleeps, the meal prices, today's date and the bookable date range (with weekdays), the house rules, and the holds made in this browser with their status. Changes nothing. Call it before quoting a price, before offering a room, and again whenever the guest asks about a hold or a date: the page and the owner change it too.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /**
   * What is free on a date, with the price of each room for the whole stay.
   *
   * :return: The action definition.
   */
  static availabilityAction() {
    return {
      name: "check_availability",
      description:
        "Say which rooms are free for a stay and what each costs in total, by running the inn's own price rules: room rate, the weekend surcharge, the long-stay discount, and breakfast and dinner per guest per night. Changes nothing. Call it before place_hold, with the dates and party the guest gave, and tell them the total and every room that fits. Dinner needs two days' notice; the result says so.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["checkIn", "nights", "guests"],
        properties: {
          checkIn: { type: "string", format: "date", description: "The first night, YYYY-MM-DD, from the guest. Use the bookable range in the last get_inn_state result." },
          nights: { type: "integer", minimum: 1, maximum: 7, description: "How many nights the guest wants." },
          guests: { type: "integer", minimum: 1, maximum: 5, description: "How many guests sleep in the room." },
          breakfast: { type: "boolean", description: "True when the guest wants breakfast, at the price in the state." },
          dinner: { type: "boolean", description: "True when the guest wants dinner, at the price in the state." },
        },
      },
      execute: (args) => App.page.checkAvailability(args),
    };
  }

  /**
   * The house rules and the inn's limits, in the owner's words.
   *
   * :return: The action definition.
   */
  static houseRulesAction() {
    return {
      name: "get_house_rules",
      description:
        "Read the owner's house rules (bath, tattoos, dinner and allergies, arrival, children, smoking, pets, quiet, payment) and the list of what this inn cannot do. Changes nothing. Call it before answering any question about the rules, tattoos, allergies or arriving late, and before telling a guest what the inn cannot do.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.inn.houseRules(),
    };
  }

  /**
   * One hold's status and receipt.
   *
   * :return: The action definition.
   */
  static getHoldAction() {
    return {
      name: "get_hold",
      description:
        "Read one hold back by its code, with the status the owner has left it in and the receipt the guest can keep. Changes nothing. Call it when the guest asks about their hold, and again in each turn that needs its status: an expired hold in an earlier turn may have ended since.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["holdId"],
        properties: {
          holdId: { type: "string", minLength: 4, maxLength: 12, description: "The hold code, such as KM-4K7Q, from place_hold or get_inn_state." },
        },
      },
      execute: (args) => App.page.getHold(args),
    };
  }

  /**
   * Place a 24-hour hold. This changes the book, so the visitor confirms it first.
   *
   * :return: The action definition.
   */
  static placeHoldAction() {
    return {
      name: "place_hold",
      description:
        "Place a 24-hour hold on one room for one stay. It takes no money and is not a confirmation: the owner confirms or declines it at the front desk. First ask the guest for the room, the first night, the nights, the guests, meals, arrival time and the name the room is for. In the turn you call it, first call website_check_availability and wait for its result: this needs that room's exact total, and results from earlier turns are not kept. Pass that total as expectedTotal. The browser asks the guest to confirm every detail. Returns the hold code and the receipt, or the inn's reason when it refuses.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roomId", "checkIn", "nights", "guests", "arrivalTime", "guestName", "expectedTotal"],
        properties: {
          roomId: { type: "string", enum: ROOMS.map((room) => room.id), description: "The room, from website_check_availability." },
          checkIn: { type: "string", format: "date", description: "The first night, YYYY-MM-DD." },
          nights: { type: "integer", minimum: 1, maximum: 7, description: "How many nights." },
          guests: { type: "integer", minimum: 1, maximum: 5, description: "How many guests sleep in the room." },
          breakfast: { type: "boolean", description: "True when the guest wants breakfast." },
          dinner: { type: "boolean", description: "True when the guest wants dinner; it needs two days' notice." },
          arrivalTime: { type: "string", minLength: 4, maxLength: 5, description: "Arrival as HH:MM, 15:00 to 23:00. After 21:00 the owner must agree to wait up." },
          guestName: { type: "string", minLength: 2, maxLength: 80, description: "The name the room is for, from the guest." },
          notes: { type: "string", maxLength: 280, description: "Anything the owner should know: allergies, a tattoo, a late train. Optional." },
          expectedTotal: { type: "integer", minimum: 0, description: "The total in yen for this exact stay, from website_check_availability in this turn." },
        },
      },
      execute: (args) => App.page.placeHold(args),
    };
  }

  /**
   * Cancel a pending hold.
   *
   * :return: The action definition.
   */
  static cancelHoldAction() {
    return {
      name: "cancel_hold",
      description:
        "Cancel a hold that is still waiting for the owner, and put the room back on sale. Call it only when the visitor asks: it changes the book. A confirmed stay can only be cancelled by the inn, and the result says so. Returns the updated hold.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["holdId"],
        properties: {
          holdId: { type: "string", minLength: 4, maxLength: 12, description: "The hold code, from get_inn_state, place_hold or get_hold." },
        },
      },
      execute: (args) => App.page.cancelHold(args),
    };
  }

  /**
   * Keep a partner site's answer with a hold, so the receipt shows it.
   *
   * :return: The action definition.
   */
  static partnerAnswerAction() {
    return {
      name: "record_partner_answer",
      description:
        "Attach a neighbouring site's answer to a hold, worded as the guest would read it, so the receipt carries the pickup or the bath slot. Call it only when the visitor asks for a taxi or a private bath: call the partner first, then record one short sentence of its answer. Changes the receipt, not the room.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["holdId", "kind", "text"],
        properties: {
          holdId: { type: "string", minLength: 4, maxLength: 12, description: "The hold code, from place_hold." },
          kind: { type: "string", enum: ["pickup", "bath"], description: "pickup for the lane taxi, bath for the bath house." },
          text: { type: "string", minLength: 2, maxLength: 300, description: "The partner's answer in one short sentence, with its time and price if it gave them. No guest names, emails or phone numbers." },
        },
      },
      execute: (args) => App.page.recordPartnerAnswer(args),
    };
  }

  /**
   * Add a request the owner must see.
   *
   * :return: The action definition.
   */
  static specialRequestAction() {
    return {
      name: "note_special_request",
      description:
        "Add a note the owner reads at the front desk before confirming, such as an allergy, a tattoo, a child's age or a train that arrives late. Call it only when the visitor asks for something the owner must arrange or agree to, and only for a hold that exists. Returns the updated hold.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["holdId", "note"],
        properties: {
          holdId: { type: "string", minLength: 4, maxLength: 12, description: "The hold code the note belongs to." },
          note: { type: "string", minLength: 2, maxLength: 280, description: "What the owner should know, in the guest's own words." },
        },
      },
      execute: (args) => App.page.noteSpecialRequest(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
