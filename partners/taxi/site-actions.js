// The taxi's operations as agent tools.
//
// Two reads and no writes: this site takes no booking and no money. Its page says so, and
// so does every answer the agent gives.

import { App } from "./script.js";

/**
 * Describes the taxi's operations.
 */
class SiteActions {
  /**
   * Register the taxi's actions.
   *
   * :param actions: The runtime registry facade.
   */
  static registerActions(actions) {
    actions.register(SiteActions.stateAction());
    actions.register(SiteActions.pickupAction());
  }

  /**
   * The car, the rides, the rules and the dates it takes.
   *
   * :return: The action definition.
   */
  static stateAction() {
    return {
      name: "get_taxi_state",
      description:
        "Read the one car, its three rides with day and evening fares, the driver's rules, what the car cannot do, today's date and the last date it takes pickups for. Changes nothing. Call it before quoting a fare or saying whether the car is free.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /**
   * One question: is the car free at a time, and what does it cost?
   *
   * :return: The action definition.
   */
  static pickupAction() {
    return {
      name: "check_pickup",
      description:
        "Say whether the one car is free for a ride at a given date, time and route, and what the ride costs, with the evening fare after 21:00. Changes nothing and books nothing. Call it when a guest asks about a pickup, and tell them the answer and the fare; this site takes no booking.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date", "time", "routeId"],
        properties: {
          date: { type: "string", format: "date", description: "The pickup date, YYYY-MM-DD." },
          time: { type: "string", minLength: 4, maxLength: 5, description: "The pickup time as HH:MM." },
          routeId: { type: "string", enum: ["station", "furukawa", "airport"], description: "The ride: station, furukawa or airport." },
        },
      },
      execute: (args) => App.page.checkPickup(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
