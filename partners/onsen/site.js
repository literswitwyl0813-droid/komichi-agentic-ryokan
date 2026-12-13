// Mounts the bath house's assistant. There is nothing here that cannot be undone, so this
// page has no confirmation dialog of its own: every action is a read.

import { App } from "./script.js";

/**
 * Boots the runtime in the bath house page.
 */
export class AssistantMount {
  /** The first chat message, once the visitor has a key. */
  static GREETING =
    "I can tell you whether either private bath is free at an hour, what it costs, and what the keeper cannot do. I take no booking: the keeper does that at the door.";

  /** No action here changes anything, so there is no dialog to write. */
  static DIALOGS = {};

  /**
   * Boot the runtime and report the result.
   *
   * :return: The engine, or null when boot failed.
   */
  static async start() {
    const status = document.getElementById("assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      if (status) {
        status.textContent = needsKey
          ? "The assistant needs your AI provider key. Add it in the settings below, or use the slot form above."
          : "The assistant is connected to this page.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent = "The assistant could not load. The slot form above still works.";
      }
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Whether the chat needs the visitor's key.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site is neither funded nor mocked and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's first chat message with this page's greeting.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Anything waiting for confirmation goes to the runtime's own dialog. This site has no
   * action of its own there.
   *
   * :param items: The actions waiting for confirmation.
   * :return: True when the visitor confirms.
   */
  static async review(items) {
    const confirmed = await AssistantMount.defaultReview(items);
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * The runtime's consent card, with focus moved to it while it waits.
   *
   * :param info: What the card shows.
   * :return: The visitor's answer.
   */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title and focus that title, unless the visitor
   * is typing in the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Put focus back in the chat input when a card left it on the page body.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
