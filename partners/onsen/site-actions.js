// The bath house's operations as agent tools: two reads, no writes.
//
// The keeper takes the booking at the door. What an agent may do here is ask, which is
// also what the inn's assistant does when a guest with a tattoo needs a bath.

import { App } from "./script.js";

/**
 * Describes the bath house's operations.
 */
class SiteActions {
  /**
   * Register the two reads.
   *
   * :param actions: The runtime registry facade.
   */
  static registerActions(actions) {
    actions.register(SiteActions.stateAction());
    actions.register(SiteActions.slotAction());
  }

  /**
   * The two baths, their hours, the shared bath's note and the keeper's rules.
   *
   * :return: The action definition.
   */
  static stateAction() {
    return {
      name: "get_bath_state",
      description:
        "Read the two private baths with their seats and hourly prices, the hours slots are sold in, the shared bath's note about tattoos, the keeper's rules, what this bath house cannot do and the dates it answers for. Changes nothing. Call it before quoting a price or saying whether a bath is free.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /**
   * One question: is a bath free at an hour, and what does it cost?
   *
   * :return: The action definition.
   */
  static slotAction() {
    return {
      name: "check_bath_slot",
      description:
        "Say whether one of the private baths is free for a one-hour slot on a date at an hour, for a party size, and what it costs. Changes nothing and books nothing. Call it when a guest asks about a private bath, and tell them the answer and the price; the keeper takes the booking.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date", "time", "bathId"],
        properties: {
          date: { type: "string", format: "date", description: "The day, YYYY-MM-DD." },
          time: { type: "string", enum: ["16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"], description: "The hour the slot starts." },
          bathId: { type: "string", enum: ["hinoki", "take"], description: "The bath: hinoki or take." },
          guests: { type: "integer", minimum: 1, maximum: 4, description: "How many guests will bathe." },
        },
      },
      execute: (args) => App.page.checkSlot(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
