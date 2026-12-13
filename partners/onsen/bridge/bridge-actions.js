// The reads this bath house shares with other agent sites.
//
// Whether a bath is free at an hour is exactly what the page shows, so it is shared with
// every site: that is how the inn's assistant can tell a guest with a tattoo where to
// bathe. Nothing personal is here, and nothing can be changed.

import { BathHouse } from "../store.js";

/**
 * Shares the baths' public facts with the sites that call this network.
 */
class BridgeActions {
  /** Every site on the web: these reads return only what the public page shows. */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.stateAction());
    actions.register(BridgeActions.slotAction());
  }

  /**
   * A fresh bath house, as a visitor's page would build it.
   *
   * :return: A BathHouse.
   */
  static house() {
    return new BathHouse();
  }

  /**
   * The baths, the hours and the keeper's rules.
   *
   * :return: The action definition.
   */
  static stateAction() {
    return {
      name: "get_bath_state",
      description:
        "Read the two private baths with their seats and hourly prices, the hours slots are sold in, the shared bath's note about tattoos, the keeper's rules and this bath house's limits. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => BridgeActions.house().state(),
    };
  }

  /**
   * Is a bath free at an hour, and what does it cost?
   *
   * :return: The action definition.
   */
  static slotAction() {
    return {
      name: "check_bath_slot",
      description:
        "Say whether one of the private baths is free for a one-hour slot on a date at an hour, for a party size, and what it costs. Changes nothing and books nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date", "time", "bathId"],
        properties: {
          date: { type: "string", format: "date", description: "The day, YYYY-MM-DD." },
          time: { type: "string", enum: ["16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"], description: "The hour the slot starts." },
          bathId: { type: "string", enum: ["hinoki", "take"], description: "The bath." },
          guests: { type: "integer", minimum: 1, maximum: 4, description: "How many guests will bathe." },
        },
      },
      execute: (args) => BridgeActions.house().checkSlot(args),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
