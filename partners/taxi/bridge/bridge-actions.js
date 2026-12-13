// The reads this taxi shares with other agent sites.
//
// Both are public facts — the fares, the rules and whether the car is free — so they are
// shared with every site, which is what lets an inn's assistant ask the car a question on
// a guest's behalf. Nothing here is personal: this site has no guest records at all.

import { Taxi } from "../store.js";

/**
 * Shares the car's public facts with the sites that call this network.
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
    actions.register(BridgeActions.pickupAction());
  }

  /**
   * A fresh taxi, as a visitor's page would build it.
   *
   * :return: A Taxi.
   */
  static taxi() {
    return new Taxi();
  }

  /**
   * The car, its rides and its rules.
   *
   * :return: The action definition.
   */
  static stateAction() {
    return {
      name: "get_taxi_state",
      description:
        "Read the one car, its three rides with day and evening fares, the driver's rules, what the car cannot do, and the dates it takes pickups for. Changes nothing. Call it before quoting a fare or saying whether the car is free.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => BridgeActions.taxi().state(),
    };
  }

  /**
   * Is the car free at a time, and what does the ride cost?
   *
   * :return: The action definition.
   */
  static pickupAction() {
    return {
      name: "check_pickup",
      description:
        "Say whether the one car is free for a ride at a given date, time and route, and what the ride costs, with the evening fare after 21:00. Changes nothing and books nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date", "time", "routeId"],
        properties: {
          date: { type: "string", format: "date", description: "The pickup date, YYYY-MM-DD." },
          time: { type: "string", minLength: 4, maxLength: 5, description: "The pickup time as HH:MM." },
          routeId: { type: "string", enum: ["station", "furukawa", "airport"], description: "The ride." },
        },
      },
      execute: (args) => BridgeActions.taxi().checkPickup(args),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
