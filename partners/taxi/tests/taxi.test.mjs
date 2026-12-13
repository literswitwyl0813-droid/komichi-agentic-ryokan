// The lane taxi: its rules, its network and its one question to the web.
//
// Run: node --test "partners/taxi/tests/*.test.mjs"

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
import { Taxi, CAR } from "../store.js";

const BASE = "http://localhost:8081";

globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), `${BASE}/`);
globalThis.Option = StubOption;
const { registerActions } = await import("../site-actions.js");
const { App } = await import("../script.js");
App.taxi.now = () => new Date(2026, 11, 14, 9, 0, 0);

/**
 * A taxi with a pinned clock.
 *
 * :return: A Taxi.
 */
function build() {
  return new Taxi({ now: () => new Date(2026, 11, 14, 9, 0, 0) });
}

test("the car and its hours are the ones the page shows", () => {
  const taxi = build();
  assert.equal(CAR.seats, 4);
  assert.equal(taxi.today(), "2026-12-14");
  assert.equal(taxi.lastDate(), "2026-12-21");
  assert.equal(taxi.state().taxi.routes.length, 3);
  assert.equal(taxi.state().taxi.routes[0].dayFareText, "¥1,800");
});

test("a 21:40 station pickup costs the evening fare, worked out by hand", () => {
  const taxi = build();
  const answer = taxi.checkPickup({ date: "2026-12-17", time: "21:40", routeId: "station" });
  assert.equal(answer.ok, true, answer.reason);
  assert.equal(answer.available, true);
  assert.equal(answer.fare, 2200);
  assert.equal(answer.fareText, "¥2,200");
  assert.equal(answer.nightSurcharge, true);
  assert.match(answer.note, /evening fare/);
  const day = taxi.checkPickup({ date: "2026-12-17", time: "18:00", routeId: "station" });
  assert.equal(day.fare, 1800);
});

test("the car is out at its two standing runs, and says which one", () => {
  const taxi = build();
  const dinner = taxi.checkPickup({ date: "2026-12-17", time: "18:40", routeId: "station" });
  assert.equal(dinner.ok, true);
  assert.equal(dinner.available, false);
  assert.equal(dinner.why, "the dinner run to the station");
  const school = taxi.checkPickup({ date: "2026-12-17", time: "07:10", routeId: "station" });
  assert.equal(school.available, false);
  // Every third day the car is in the workshop before nine.
  const workshop = taxi.checkPickup({ date: "2026-12-15", time: "08:00", routeId: "station" });
  assert.equal(workshop.available, false);
  assert.match(workshop.why, /workshop/);
  const afterNine = taxi.checkPickup({ date: "2026-12-15", time: "09:00", routeId: "station" });
  assert.equal(afterNine.available, true);
});

test("the car refuses a time outside its hours, a day too far ahead and a route it does not run", () => {
  const taxi = build();
  assert.equal(taxi.checkPickup({ date: "2026-12-17", time: "23:00", routeId: "station" }).ok, false);
  assert.match(taxi.checkPickup({ date: "2026-12-17", time: "05:30", routeId: "station" }).reason, /06:00 to 22:10/);
  assert.match(taxi.checkPickup({ date: "2026-12-30", time: "10:00", routeId: "station" }).reason, /a week ahead/);
  assert.match(taxi.checkPickup({ date: "2026-12-13", time: "10:00", routeId: "station" }).reason, /has passed/);
  assert.equal(taxi.checkPickup({ date: "2026-12-17", time: "10:00", routeId: "kyoto" }).ok, false);
  assert.equal(taxi.checkPickup({ date: "2026-12-17", time: "ten", routeId: "station" }).ok, false);
});

test("the network is valid, front_man matches the manifest, and every action is a read", async () => {
  const config = JSON.parse(await readFile(new URL("../komichi_taxi.network.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  const network = new AgentNetwork(config, "komichi_taxi");
  assert.deepEqual(validateNetwork(network).errors, []);
  assert.equal(network.findFrontMan(), manifest.networks[0].front_man);
  assert.ok(!JSON.stringify(config).includes("make up a realistic response"));
  assert.equal(manifest.peer_policy.mode, "closed");

  const registry = new ActionRegistry();
  await registerActions({ register: registry.register.bind(registry, { base: BASE, network: "komichi_taxi" }) });
  const registered = new Map();
  for (const entry of registry.catalog({ base: BASE, network: "komichi_taxi" })) {
    registered.set(entry.name, entry);
  }
  for (const name of manifest.actions.agentTools) {
    assert.ok(registered.has(name), `${name} is not registered`);
    assert.equal(registered.get(name).availability, "local-only");
    assert.equal(registered.get(name).effect, "read", `${name} must not change anything`);
    assert.ok(!JSON.stringify(registered.get(name).description).includes("TODO"));
  }
});

test("the front agent asks the car through its tool and gets the fare back", async () => {
  const config = JSON.parse(await readFile(new URL("../komichi_taxi.network.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  const network = new AgentNetwork(config, "komichi_taxi");
  const registry = new ActionRegistry();
  await registerActions({ register: registry.register.bind(registry, { base: BASE, network: "komichi_taxi" }) });
  const model = new ScriptedModel([
    { tool: "website_check_pickup", arguments: { date: "2026-12-17", time: "21:40", routeId: "station" } },
    { text: "The car is free at 21:40 for ¥2,200." },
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
  const entry = table.toolByName.get("website_check_pickup");
  const receipt = await dispatchToolCall(ctx, entry, { date: "2026-12-17", time: "21:40", routeId: "station" }, null, []);
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.fareText, "¥2,200");
  const answer = await runAgent(ctx, ctx.frontMan, "Is the car free at 21:40 on Thursday?", null, []);
  assert.match(answer.text, /2,200/);
});

test("the bridge shares the two reads with every site, and nothing else", async () => {
  const bridge = JSON.parse(await readFile(new URL("../bridge/agent-manifest.json", import.meta.url), "utf8"));
  assert.equal(bridge.actions.module, "./bridge-actions.js");
  const definitions = [];
  await import(new URL("../bridge/bridge-actions.js", import.meta.url).href).then((module) => {
    return module.registerActions({ register: definitions.push.bind(definitions) });
  });
  assert.deepEqual(definitions.map((definition) => definition.name).sort(), ["check_pickup", "get_taxi_state"]);
  for (const definition of definitions) {
    assert.equal(definition.effect, "read");
    assert.deepEqual(definition.callerOrigins, ["*"]);
  }
});
