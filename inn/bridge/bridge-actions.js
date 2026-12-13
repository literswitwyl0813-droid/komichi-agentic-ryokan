// The reads this inn shares with other agent sites, through its action bridge.
//
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// asks the inn something, the bridge runs these in a hidden frame on this origin, which
// has no page. A partner gets only these two reads, and only because its own agents list
// them as website_check_availability and website_get_house_rules.
//
// Nothing from one visitor's page is here: no holds, no names, no notes. What these
// return is what the public page already shows — free rooms, prices, the owner's rules —
// so they are shared with every site on the web.

import { Inn } from "../store.js";

/**
 * Shares the inn's public facts with the sites that call its network.
 */
class BridgeActions {
  /** How many days ahead the availability read may look, to keep an answer small. */
  static MAX_NIGHTS = 7;

  /**
   * Every site on the web. These two reads return only what the public page shows.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.availabilityAction());
    actions.register(BridgeActions.houseRulesAction());
  }

  /**
   * A fresh inn, as a new visitor's page would build it: same rooms, same paper book,
   * same rules, and the holds this browser already has.
   *
   * :return: An Inn.
   */
  static inn() {
    return new Inn();
  }

  /**
   * What is free and what it costs, through the inn's own price rules.
   *
   * :return: The action definition.
   */
  static availabilityAction() {
    return {
      // The page's own action has the same name and input, so the network's instructions
      // fit the page and the bridge alike.
      name: "check_availability",
      description:
        "Say which of the six rooms are free for a stay and what each costs in total, by running the inn's own price rules: room rate, the weekend surcharge, the long-stay discount, and breakfast and dinner per guest per night. Changes nothing. Call it before answering another site about free dates or prices, and tell the guest the total and every room that fits.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["checkIn", "nights", "guests"],
        properties: {
          checkIn: { type: "string", format: "date", description: "The first night, YYYY-MM-DD." },
          nights: { type: "integer", minimum: 1, maximum: 7, description: "How many nights." },
          guests: { type: "integer", minimum: 1, maximum: 5, description: "How many guests sleep in the room." },
          breakfast: { type: "boolean", description: "True when the guest wants breakfast." },
          dinner: { type: "boolean", description: "True when the guest wants dinner; it needs two days' notice." },
        },
      },
      execute: (args) => BridgeActions.inn().checkAvailability(args),
    };
  }

  /**
   * The owner's rules and the inn's limits.
   *
   * :return: The action definition.
   */
  static houseRulesAction() {
    return {
      name: "get_house_rules",
      description:
        "Read the owner's house rules (bath, tattoos, dinner and allergies, arrival, children, smoking, pets, quiet, payment) and the list of what this inn cannot do. Changes nothing. Call it before answering another site about the rules or about arriving late.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => BridgeActions.inn().houseRules(),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
