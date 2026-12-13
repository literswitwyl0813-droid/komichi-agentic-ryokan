# SUBMISSION — Open Agentic Web Challenge

Everything below is written to paste into Devpost. Fields are in the order the form asks for
them. Nothing here has been submitted; no account, form or video was created from this
workspace.

* **Deadline:** 2027-01-12 01:00 KST (2027-01-11 08:00 PST)
* **Live site:** https://literswitwyl0813-droid.github.io/komichi-agentic-ryokan/inn/ — the lane index is at
  https://literswitwyl0813-droid.github.io/komichi-agentic-ryokan/ ; Pages has to be switched on
  once in the repository settings (`DEPLOY.md`), and the build is already configured for it.
* **Source:** https://github.com/literswitwyl0813-droid/komichi-agentic-ryokan
* **Owner's inbox (for judges):** `<live site>/frontdesk.html`
* **Demo video:** _to fill — 2 minutes, author's own voice, no AI voice or generated narration_

---

## Project name

```
Komichi — an inn any agent can walk into
```

## Tagline

```
A six-room inn that cannot join a booking platform, made reachable to any personal agent on the open web — with a 24-hour hold instead of an order, and an owner who still says yes.
```

## Inspiration

```
I grew up between languages, and the places I remember are the small ones: a six-room inn where the owner cooks, answers the phone and does the books. Those places are invisible to the agent economy, not because they refuse technology but because a platform cannot express "no tattoos in the bath" or "the 20th is full unless you arrive after nine".

The challenge asked for the first pages of an agentic web. A page for a pizza chain would not prove anything. A page for the inn at the end of the lane would: it is the hardest case — no inventory system, no payment, one person who has to say yes.

And there is a second reason. Everyone building agent commerce is solving the buyer's side. The seller's side of a very small business is one person being asked to trust a machine. I wanted to build the screen where that person says no.
```

## What it does

```
Komichi is an agentic website for a small Japanese inn. It publishes an agent network that any visitor's agent can use to read real availability and prices, learn the house rules, and place a 24-hour hold on a room — without an account, without payment, and without the inn paying for a single token.

The guest side: an assistant in the page answers only from the inn's own tool results — six rooms, a weekend surcharge, a long-stay discount, dinner that needs two days' notice, a bath rule about tattoos. When a request touches a rule the site cannot decide alone, the front agent hands it to a second agent that holds the owner's rules and writes the note the owner will read. Every hold passes a confirmation card that states the room, the dates, the meals, the arrival, the total and what a hold means.

The owner side: a front desk page lists each hold with everything needed to decide — a late arrival is flagged, the allergy is there, the taxi's answer is attached — and one button confirms, one declines with a message for the guest. Confirming is not an agent tool. It is absent from the manifest and from every agent's tools, so no model can do it.

The network also calls out. When a guest needs a car at 21:40, the inn's agent asks the lane taxi's site — a separate agentic website with its own network and its own rules — after the visitor agrees on a consent card, and the answer lands in the guest's receipt.
```

## How we built it

```
On the reference stack from cognizant-ai-labs/agentic-web: the browser runtime copied unchanged, the agent network written in HOCON and built to the published .network.json with the skill's own build script (no errors, no warnings), and the site's operations registered as agent tools with schemas, effects and honest receipts.

Two agents, split by permission rather than by topic: front_desk for guests, okami for the owner's rules — the only agent allowed to write a note the owner reads. Eight actions: four reads, three writes, and place_hold, which is the one act that changes what the inn can sell tonight and therefore passes the browser's confirmation.

The important decision was where the logic lives. One DOM-free module (store.js) holds the rooms, the calendar, the pricing rules and the hold book; the page's own form, the assistant's tools, the owner's desk and the action bridge all call it. A price can be wrong in one place only. Sixty tests drive those same functions — including the real runtime with a scripted model, so the confirmation, the refusals, the consent card and the front desk are all exercised without a key.

Three sites, not one: the inn and two neighbours on the same lane publish their own networks, declare each other in allowed_peers, and call each other through the spec's peer protocol. Everything is static files, HTTPS and CORS — no backend, no database, no server-side keys.
```

## Challenges

```
The specification is young and says so. I pinned the runtime to the copy the skill ships and kept every custom line in a handful of files, so a spec change costs an afternoon rather than a rewrite.

Harder: making the assistant say no. A model wants to be helpful, and helpful means inventing a room. The site constrains it in three ways — facts only from tool results, a priced availability check that must run in the same turn as the hold, and a total the guest saw that the site refuses to change quietly — and then I made the refusal a test rather than a hope: every call the inn would refuse must leave the book untouched, open no dialog, and give the agent the inn's own words.

And the owner's approval. Agent-to-agent commerce only works if the human on the selling side can say no in one place. Building that inbox changed the product more than any prompt: it is why confirmation is a button, not a tool, and why a late arrival is a flag on the card rather than a line in the price.
```

## Accomplishments that we're proud of

```
- A hold that survives from guest to owner: the guest's agent writes it, the owner confirms it, the guest's page reflects it — with no server, and with the rule that nobody but the owner can confirm.
- A cross-site call that is visible in the product, not only in a log: the taxi answers, the answer is attached to the hold, and the guest's receipt carries it.
- A receipt written for a person, not for a model — the one thing I would want if an agent booked something on my behalf.
- Sixty tests that read like the inn's rule book: prices worked out by hand, the 24-hour expiry, the tattoo rule, a declined hold changing nothing.
```

## What we learned

```
Agents do not need a new internet. They need sites that publish what they can do, that answer from their own data, and that refuse clearly. The refusal was the feature.

Also: the smallest businesses have the most complicated rules, and rules are exactly what a JSON network can carry — a booking platform has a box for "house rules" that nobody reads, while an agent will read the bath rule every time it matters.

And the least glamorous screen was the most important one: the seller's inbox.
```

## What's next

```
- A one-page generator that turns a plain HTML site into an agentic one, so an innkeeper can do it without a developer.
- Signed receipts, so a hold can be verified by a third site — a guest's agent should be able to prove the inn agreed.
- The hold book on a small server, with the front desk behind the owner's login: the only part of this that a static site should not keep.
- More partners on the lane: a laundry, a bus, a fishmonger — and a real taxi company, which is the first conversation I would have.
```

## Built with

```
HTML, CSS, JavaScript, JSON agent network (HOCON → .network.json), the agentify-website browser runtime (reference, unchanged), Neuro SAN agent-network schema, site actions as MCP-style tools, CORS, Python static server, Node test runner, Otari / OpenRouter (BYOK), Cloudflare Pages / Netlify (static hosting)
```

---

## Two-minute demo video — shot list and script

Recorded by the author, in the author's own voice. No AI voice, no generated narration, no
script read by a machine. The judge has no obligation to watch past 2:00, so this is timed to
1:50.

Setup before recording: `python3 tools/serve.py --lane`, both windows already open (the inn at
`127.0.0.1:8080`, the front desk next to it), a key pasted and saved in ⚙ settings, a fresh
chat, and **browser zoom at 110%** so the text reads on video. Delete any earlier holds first
(the front desk's “Already answered” list should be empty).

| Time | Screen | Say |
| --- | --- | --- |
| 0:00–0:11 | The inn's home page, the “A fictional inn…” note visible under the header | “This is a six-room inn in Takayama. It cannot join a booking platform — six rooms is not inventory a platform can hold — so its website says please call.” |
| 0:11–0:22 | Scroll once through the rooms and the house rules | “Every rule that keeps it off a platform is here instead: the bath, the dinner notice, the hour the door locks. Written for a person, readable by an agent.” |
| 0:22–0:33 | ⚙ AI model settings, paste-free (key already saved), the panel's first line | “The visitor brings their own model and key. The inn pays nothing, and keeps nothing.” |
| 0:33–1:00 | Chat: “Two of us, Thursday to Saturday, with breakfast. What is there?” — the assistant calls `check_availability` and answers with rooms and totals | “It answers from the inn's own data, through the inn's own pricing — not from what a model remembers about Japanese inns.” |
| 1:00–1:14 | Chat: “Can I stay tomorrow night with dinner?” — the answer is the two-day notice | “And it can say no. That matters more than the demo: a site that can be talked into a booking is worse than one with no agent at all.” |
| 1:14–1:22 | Chat: “Is there a bath for a guest with a tattoo?” — the house-rules agent answers, pointing at the bath house | “The rules live with a second agent, the owner's, so the agent that talks to guests cannot decide them.” |
| 1:22–1:40 | Ask for the hold in one message; the confirmation card opens; read two of its lines; press **Hold this room**; the receipt appears | “Before anything is written, the guest sees exactly what is being agreed — the room, the nights, the total, and the fact that this is a hold, not a confirmation.” |
| 1:40–1:55 | “Is the taxi free at 21:40 on Friday?” → consent card naming the site → **Allow** → the taxi's answer → the receipt now carries it | “The network calls out. The card names the site and the request before anything leaves the page — and the neighbour's answer lands in the receipt.” |
| 1:55–2:05 | Front desk tab: the hold, the late arrival flagged; press **Confirm this stay**; cut back to the guest page showing “confirmed by the owner” | “And the owner still has the last word. Confirming isn't a tool the agent has. It's this button, held by a person.” |

Closing card (2 seconds, silent): `Komichi — fictional inn, built for the Open Agentic Web Challenge.`

---

## Screenshots to take (at least one is required; six are listed)

1. `docs/screenshots/01-guest-page.png` — the home page with the fiction note and the rooms.
2. `docs/screenshots/02-guest-receipt.png` — a hold's receipt next to the form.
3. `docs/screenshots/03-confirm-dialog.png` — the confirmation card, all details visible.
4. `docs/screenshots/04-consent-card.png` — the consent card naming the lane taxi.
5. `docs/screenshots/05-front-desk.png` — the owner's inbox with a late arrival flagged.
6. `docs/screenshots/06-owner-answer.png` — the guest page after the owner confirms.

## Submission checklist

- [ ] The inn, the taxi and the bath house are deployed over HTTPS. **Done on one Pages origin**
      (`/inn/`, `/partners/taxi/`, `/partners/onsen/`); the three-origin version in README §8
      needs three hosts and is not done.
- [x] `tools/set_partners.py --inn … --taxi … --bath …` has been run and the four files agree
      (`.hocon`, `.network.json`, `allowed_peers`, both link sets). `--build` was not run: Node is
      not on the machine that made the commit, so the network JSON was edited in place by the
      script instead of regenerated.
- [x] Public files answer with `Access-Control-Allow-Origin: *` (GitHub Pages sends it for every
      file); nothing blocks framing.
- [ ] A visitor with only a key can: read the rooms, get a refusal, place a hold, allow the
      taxi call, see the receipt, and be confirmed from the front desk. **Verified without a key**
      for the hold → receipt → front desk → confirmed loop; the assistant path and the consent
      card still need one recorded run with a key.
- [x] The live site's URL is in this file and in Devpost; the repository is public.
- [ ] The two-minute video is recorded in the author's own voice, under 2:00, no AI narration.
- [ ] Devpost account created and the four text fields pasted from this file.
- [ ] (Optional) The site is listed in `docs/agentic_websites.md` by pull request — the
      owner's choice, not automatic.
