// The lane bath house: its rules, its network and the one question it answers for the web.
//
// Run: node --test "partners/onsen/tests/*.test.mjs"

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { buildToolTable, dispatchToolCall, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";
import { ScriptedModel } from "./scripted_model.mjs";
import { BathHouse, BATHS } from "../store.js";

const BASE = "http://[::1]:8082";

globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), `${BASE}/`);
globalThis.Option = StubOption;
const { registerActions } = await import("../site-actions.js");
const { App } = await import("../script.js");
App.house.now = () => new Date(2026, 11, 14, 9, 0, 0);

/**
 * A bath house with a pinned clock.
 *
 * :return: A BathHouse.
 */
function build() {
  return new BathHouse({ now: () => new Date(2026, 11, 14, 9, 0, 0) });
}

test("the two baths and their hours are the ones the page shows", () => {
  const house = build();
  assert.equal(BATHS.length, 2);
  assert.equal(house.today(), "2026-12-14");
  assert.equal(house.lastDate(), "2026-12-28");
  const state = house.state();
  assert.equal(state.bathHouse.baths.find((bath) => bath.bathId === "hinoki").perHourText, "¥2,500");
  assert.equal(state.bathHouse.baths.find((bath) => bath.bathId === "take").seats, 2);
  assert.equal(state.bathHouse.slots.length, 7);
});

test("a free Hinoki hour costs ¥2,500, worked out by hand", () => {
  const house = build();
  const answer = house.checkSlot({ date: "2026-12-17", time: "20:00", bathId: "hinoki", guests: 3 });
  assert.equal(answer.ok, true, answer.reason);
  assert.equal(answer.available, true);
  assert.equal(answer.price, 2500);
  assert.equal(answer.priceText, "¥2,500");
  assert.match(answer.note, /up to 4 guests, ¥2,500/);
  const take = house.checkSlot({ date: "2026-12-17", time: "19:00", bathId: "take", guests: 2 });
  assert.equal(take.price, 2000);
});

test("the keeper's standing bookings and the boiler service are the only taken hours", () => {
  const house = build();
  const hinoki = house.checkSlot({ date: "2026-12-17", time: "18:00", bathId: "hinoki", guests: 2 });
  assert.equal(hinoki.available, false);
  assert.equal(hinoki.why, "a standing booking");
  const take = house.checkSlot({ date: "2026-12-17", time: "20:00", bathId: "take", guests: 2 });
  assert.equal(take.available, false);
  // Every fourth day the boiler is serviced until 17:00; 16 December is such a day.
  const service = house.checkSlot({ date: "2026-12-16", time: "16:00", bathId: "hinoki", guests: 1 });
  assert.equal(service.available, false);
  assert.match(service.note, /boiler is serviced/);
  const afterService = house.checkSlot({ date: "2026-12-16", time: "17:00", bathId: "hinoki", guests: 1 });
  assert.equal(afterService.available, true);
});

test("the bath house refuses an hour it does not sell, a party too large and a day too far ahead", () => {
  const house = build();
  assert.equal(house.checkSlot({ date: "2026-12-17", time: "15:00", bathId: "hinoki" }).ok, false);
  assert.match(house.checkSlot({ date: "2026-12-17", time: "23:00", bathId: "hinoki" }).reason, /16:00 to 22:00/);
  assert.match(house.checkSlot({ date: "2026-12-17", time: "20:00", bathId: "take", guests: 3 }).reason, /Take bath seats 2/);
  assert.match(house.checkSlot({ date: "2027-01-10", time: "20:00", bathId: "hinoki" }).reason, /two weeks ahead/);
  assert.match(house.checkSlot({ date: "2026-12-13", time: "20:00", bathId: "hinoki" }).reason, /has gone/);
  assert.equal(house.checkSlot({ date: "2026-12-17", time: "20:00", bathId: "rotenburo" }).ok, false);
});

test("the network is valid, front_man matches the manifest, and every action is a read", async () => {
  const config = JSON.parse(await readFile(new URL("../komichi_onsen.network.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  const network = new AgentNetwork(config, "komichi_onsen");
  assert.deepEqual(validateNetwork(network).errors, []);
  assert.equal(network.findFrontMan(), manifest.networks[0].front_man);
  assert.ok(!JSON.stringify(config).includes("make up a realistic response"));
  assert.equal(manifest.peer_policy.mode, "closed");

  const registry = new ActionRegistry();
  await registerActions({ register: registry.register.bind(registry, { base: BASE, network: "komichi_onsen" }) });
  const registered = new Map();
  for (const entry of registry.catalog({ base: BASE, network: "komichi_onsen" })) {
    registered.set(entry.name, entry);
  }
  for (const name of manifest.actions.agentTools) {
    assert.ok(registered.has(name), `${name} is not registered`);
    assert.equal(registered.get(name).availability, "local-only");
    assert.equal(registered.get(name).effect, "read", `${name} must not change anything`);
    assert.ok(!JSON.stringify(registered.get(name).description).includes("TODO"));
  }
});

test("the keeper's agent asks about a slot through its tool and gets the price back", async () => {
  const config = JSON.parse(await readFile(new URL("../komichi_onsen.network.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  const network = new AgentNetwork(config, "komichi_onsen");
  const registry = new ActionRegistry();
  await registerActions({ register: registry.register.bind(registry, { base: BASE, network: "komichi_onsen" }) });
  const model = new ScriptedModel([
    { tool: "website_check_bath_slot", arguments: { date: "2026-12-17", time: "20:00", bathId: "hinoki", guests: 2 } },
    { text: "The Hinoki bath is free at 20:00 for ¥2,500." },
  ]);
  const ctx = {
    network: network,
    manifest: manifest,
    actions: registry,
    baseOrigin: BASE,
    displayOrigin: new URL(BASE).host,
    trace: new TraceBus(),
    isTop: true,
    frontMan: network.findFrontMan(),
    history: [],
    llm: model,
    confirmWebsiteActions: async () => true,
  };
  const spec = network.getAgentSpec(network.findFrontMan());
  const table = await buildToolTable(ctx, spec, [], null);
  const entry = table.toolByName.get("website_check_bath_slot");
  const receipt = await dispatchToolCall(ctx, entry, { date: "2026-12-17", time: "20:00", bathId: "hinoki", guests: 2 }, null, []);
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.priceText, "¥2,500");
  const answer = await runAgent(ctx, ctx.frontMan, "Is the Hinoki bath free at 20:00 on Thursday?", null, []);
  assert.match(answer.text, /2,500/);
});

test("the bridge shares the two reads with every site, and nothing else", async () => {
  const bridge = JSON.parse(await readFile(new URL("../bridge/agent-manifest.json", import.meta.url), "utf8"));
  assert.equal(bridge.actions.module, "./bridge-actions.js");
  const definitions = [];
  await import(new URL("../bridge/bridge-actions.js", import.meta.url).href).then((module) => {
    return module.registerActions({ register: definitions.push.bind(definitions) });
  });
  assert.deepEqual(definitions.map((definition) => definition.name).sort(), ["check_bath_slot", "get_bath_state"]);
  for (const definition of definitions) {
    assert.equal(definition.effect, "read");
    assert.deepEqual(definition.callerOrigins, ["*"]);
  }
});
