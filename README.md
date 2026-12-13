# Komichi Ryokan — an inn any agent can walk into

A working open agentic website for a six-room inn that cannot join a booking platform.
Any visitor's AI agent can read the inn's real rooms, prices and house rules, check what is
free, and place a **24-hour hold** — and the one thing no agent can do is confirm it. The
owner confirms at her own front desk.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/)
(Cognizant AI Lab · MIT NANDA · Mozilla · AWS · UT Austin · AI Commons), following the
[MVP Profile 0.3 specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

**Author:** Lee Yebeen (이예빈) · **Demo status:** fictional inn, no payment, no real booking.

---

## 1. The problem the site is about

An inn with six rooms has one owner. It answers the phone between cooking and laundry, so it
does not appear on a booking platform: a platform cannot hold inventory for six rooms, cannot
express “no tattoos in the shared bath”, and cannot decide whether the kitchen can manage a
shellfish allergy. Its website says *please call*, and the person who answers is the person
making dinner.

Meanwhile guests have started travelling with agents. An agent planning a night in Takayama
has no way to reach that inn, because the inn is not on a platform and its website says
nothing a machine can read.

**Komichi is that inn's door for agents.** Not a marketplace: six rooms, one page, and the
rules written where a machine can find them and a person can still read them.

## 2. What it does

### The guest

* Asks the assistant (running in their own browser, on their own key) what is free:
  *“Two of us, Thursday to Saturday, with breakfast — what is there?”*
* The assistant answers **only from the site's own tool results** — real rooms, real prices,
  the weekend surcharge, the long-stay discount, the two-day notice dinner needs.
* When the request meets a rule the site cannot decide alone (a tattoo, an allergy, a train
  arriving at 22:40), it hands the question to the owner's-rules agent and records a note the
  owner reads before confirming.
* To hold a room, the guest sees a **confirmation card** — room, dates, meals, arrival,
  price, what the hold means — and presses the button. The hold lasts 24 hours and takes no
  money.
* The page leaves a **receipt**: one block of plain text with the hold code, the stay, the
  price, the terms and the owner's answer, which the guest can hand to their own agent.

### The owner (the half that makes it a product)

`frontdesk.html` lists every hold with everything needed to decide: who, which room, which
nights, meals, a late arrival, the price, the guest's note, and any answer from the taxi or
the bath house. One button confirms, one declines with a message for the guest.

**Confirmation is deliberately not an agent tool.** It does not exist in
`agent-manifest.json` and in no agent's `tools` list, so no model — however confused — can
confirm a stay. Standing in for the owner is not a prompt rule here; it is an absence.

### Next door on the lane

Two more agentic websites, published and built exactly like the inn:

* **Komichi Lane Taxi** (`partners/taxi/`) — one car, three rides; answers “is it free at
  21:40 and what does it cost?” and says plainly that it takes no booking.
* **Komichi Lane Bath House** (`partners/onsen/`) — two private cypress baths by the hour,
  which is where a guest with a tattoo is told to go.

The inn's agent calls them through the spec's peer protocol: the visitor gets a consent card
naming the site and the request before anything leaves the page; the partner's network runs in
the same browser, on the same key, and its answer goes back into the hold's receipt.

## 3. What is in the box

```text
komichi-agentic-ryokan/
├── inn/                                  the inn's agentic website
│   ├── index.html  styles.css  script.js  the guest page (rooms, calendar, hold form, receipt)
│   ├── frontdesk.html  frontdesk.js        the owner's inbox: confirm / decline
│   ├── store.js                            rooms, calendar, prices, holds — no DOM
│   ├── site-actions.js                     the 8 actions the agents may call
│   ├── site.js                             mounts the runtime, owns the confirmation dialog
│   ├── komichi_ryokan.hocon                the network, in the spec's HOCON form
│   ├── komichi_ryokan.network.json         generated: the file the browser loads
│   ├── agent-manifest.json  links.json     the public bundle
│   ├── agent-mcp.json  .well-known/        generated discovery files
│   ├── bridge/action-bridge.html           generated: what other sites load
│   ├── bridge/bridge-actions.js            the two public reads other sites may call
│   ├── runtime/                            the reference browser runtime, copied unchanged
│   └── tests/                              46 tests: the rules, the runtime, the desk
├── partners/
│   ├── taxi/                               one car, two reads, no writes
│   └── onsen/                              two baths, two reads, no writes
├── tools/
│   ├── serve.py                            static server with the headers this spec needs
│   └── set_partners.py                     points the inn at live partner addresses
├── docs/                                   screenshots and the demo notes
├── SUBMISSION.md                           the Devpost copy and the two-minute script
└── README.md
```

## 4. How it is built (and why it is not a demo shell)

| Spec requirement | Where it lives |
| --- | --- |
| A public `.json` describing the agent network | `inn/agent-manifest.json`, `inn/komichi_ryokan.network.json` |
| A runtime that runs the network in the browser | `inn/runtime/` — the reference runtime (`agentify-website`), **copied unchanged** |
| An interface to the network | `#assistant` on the guest page, `frontdesk.html` for the owner |
| An interface for the LLM and its key | the runtime's ⚙ settings; the key is the visitor's, never the inn's |
| Sites that call, and are called | `komichi_taxi` and `komichi_onsen` as peers; the inn's own bridge for callers |

**Two agents, for one reason each.**

* `front_desk` — the guest's agent: reads the inn, prices a stay, places and cancels holds,
  asks the neighbours.
* `okami` *(the owner)* — the house's knowledge: the bath and tattoo rule, dinner notice,
  allergies, arrival hours, children, pets, payment. It is the only agent that may write a
  note the owner reads.

Splitting them is a decision about permissions, not style: the agent that talks to guests
cannot see or change what the owner must agree to alone.

**Eight actions, and no more.**

| Action | Effect | Why |
| --- | --- | --- |
| `get_inn_state` | read | rooms, prices, rules, bookable window, this browser's holds |
| `check_availability` | read | the inn's own pricing, run for a real date and party |
| `get_house_rules` | read | the owner's rules, in her words |
| `get_hold` | read | one hold's status and receipt |
| `place_hold` | irreversible | creates the 24-hour hold; **the browser asks first** |
| `cancel_hold` | write | puts the room back |
| `record_partner_answer` | write | attaches the taxi's or bath house's answer to the hold |
| `note_special_request` | write | the note the owner reads |

`place_hold` is marked `irreversible` on purpose. A hold can be cancelled, but it is the one
act that changes what the inn can sell tonight, so the visitor sees every detail — including
the total, recomputed from the inn's own rules — before anything is written. The dialog is
not decoration: the runtime runs nothing until its own button is pressed, and when the inn
would refuse the stay, no dialog opens and the agent gets the reason.

**One implementation of every rule.** `store.js` holds the rooms, the calendar, the prices and
the hold book with no DOM at all. The page's form, the assistant's tools, the owner's front
desk and the bridge that partner sites call all run that same code, so a price can only be
wrong in one place. The tests drive the same functions the browser does.

**The data is honest about what a static site can do.** Holds live in the visitor's browser
(`localStorage`), which is what makes the guest page and the front desk agree without a
server — and is stated in the README and in the page. A real inn would keep the hold book
server-side and put the front desk behind a login; the product shape would not change.

## 5. Run it

### What you need

* **Python 3.9+** to serve the sites (no other dependency).
* **Node.js 22+** only if you want to rebuild a network or run the tests.
* A checkout of [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web)
  for its `skills/agentify-website/scripts/build_network.mjs` and its tests' conventions.
* For the chat itself: an API key from **Otari** (`https://api.otari.ai/api/v1`) or
  **OpenRouter**, or any OpenAI-compatible router. The site never holds a key.

### The three sites, on three host names

```shell
python3 tools/serve.py --lane
```

```text
  inn            http://127.0.0.1:8080/
  taxi           http://localhost:8081/
  onsen          http://[::1]:8082/
```

Open the inn at <http://127.0.0.1:8080/> and the owner's desk at
<http://127.0.0.1:8080/frontdesk.html>. Expand **⚙ AI model settings** in the “Ask Komichi”
section, paste your key, and **Save and start**.

Three host names, not three ports on one: on loopback the runtime also keeps the visitor's
setup in a cookie per host name, so two sites on one host name would share the key. A machine
without an IPv6 loopback gets the bath house on `127.0.0.2:8082` instead, and `serve.py` says
so; see `tools/set_partners.py` to point the inn's published network at it.

### Try it without a key

The page is a working product on its own: choose a room, a date and a party in **Hold a
room**, press **Ask for the hold**, and read the receipt. Then open the front desk in the same
browser and press **Confirm this stay**; the guest page shows the answer within a few seconds.

### Rebuild a network after editing it

```shell
cd inn
node <agentic-web>/skills/agentify-website/scripts/build_network.mjs \
     komichi_ryokan.hocon --manifest agent-manifest.json
node <agentic-web>/skills/agentify-website/scripts/build_network.mjs \
     komichi_ryokan.hocon --manifest agent-manifest.json --check
```

The build parses the HOCON with the runtime's own parser, validates it, and checks the things
the runtime would accept but a good site would not: stale `website_*` names, a missing bridge,
a partner origin missing from `allowed_peers`, instructions over budget. All three networks
build with **no errors and no warnings**.

## 6. Tests

```shell
# from hackathons/komichi-agentic-ryokan/
node --test "inn/tests/*.test.mjs"            # 46 tests
node --test "partners/taxi/tests/*.test.mjs"  #  7 tests
node --test "partners/onsen/tests/*.test.mjs" #  7 tests
```

All **60** pass, with no network access and no LLM key. They are not smoke tests:

* **The rules, by hand.** Two nights in the Ume room with breakfast and dinner is ¥86,000
  (room ¥22,000 × 2, the Friday surcharge ¥2,000, breakfast ¥2,200 × 2 × 2, dinner ¥7,800 × 2
  × 2). The third night takes ¥1,500 off each night. Dinner two days out is refused with the
  first date it can be served. A hold takes exactly its own room and nights off sale.
* **The lifecycle.** A hold expires by itself at 24 hours and the room goes back; a confirmed
  stay can only be cancelled by the inn; a decline keeps the owner's words for the guest.
* **The real runtime.** `tests/agentified.test.mjs` builds the runtime's own objects and drives
  them with a scripted model: the front agent reads the inn through `website_get_inn_state`,
  the write tool changes the book, `place_hold` is hidden without a confirmation callback, a
  declined call changes nothing, every refused call leaves the book untouched and gives the
  agent the inn's own reason, and one model call sends 6,813 characters of system prompt plus
  7,991 of tool definitions — under the 16,000 budget that the visitor pays for.
* **The pages.** `tests/frontdesk.test.mjs` operates the owner's buttons against the real
  `frontdesk.html`; the guest page's own form stores the same record the agent's `place_hold`
  stores, and shows the inn's refusal when it should.
* **No agent can confirm.** A test asserts that `confirm_hold` and `decline_hold` appear in no
  network, in no agent's tools and in no manifest.

## 7. How this answers the four judging criteria

**Technological Implementation.** The published bundle is the spec's shape: a manifest, a
resolved network in JSON (generated from HOCON by the reference build), the reference runtime
unchanged, both interfaces, and BYOK. Site actions carry schemas, effects and honest receipts;
the write path is a real confirmation with a recomputed total; peers are declared with
`allowed_peers`, a closed peer policy, `link_labels` and the consent card; the bridge shares two
public reads and nothing personal; discovery files (`agent-mcp.json`, `.well-known/nsdeploy*`)
are generated, not hand-written. The build and 60 tests hold all of it in place.

**Design.** Two screens that form a loop, not one screen that performs: the guest holds, the
owner answers, the guest sees it. The confirmation card is written for a person (“The inn keeps
the room for you until this time tomorrow”), the receipt is written to be read aloud on the
phone, and the page works with no key at all. Six rooms, a calendar strip that counts real
availability, house rules as data, and a late-arrival flag that means “confirming means waiting
up” — the details a small inn actually has.

**Potential Impact.** Japan alone has tens of thousands of small inns and guesthouses with no
platform presence; their alternative today is a telephone. A 24-hour hold is exactly the unit a
small owner can safely delegate to a machine: it blocks nothing permanently, costs nothing, and
expires. The site also shows the missing piece for agent commerce generally — a seller-side
inbox where a human says no.

**Quality of the Idea.** The pizza example (the one everyone forks) sells a product. Komichi
sells a *question with an expiry*. The interesting primitives follow from the domain: hold
instead of order, negotiation of house rules instead of a cart, an approval inbox instead of a
checkout, and the rule that the seller's yes is not programmable — a site that can be talked
into a booking is worse than a site with no agent at all.

## 8. Putting it online

Three static hosts, one per site — for example three Cloudflare Pages or Netlify sites:

| Site | Folder | Its network URL |
| --- | --- | --- |
| Inn | `inn/` | `https://inn.example/komichi_ryokan` |
| Taxi | `partners/taxi/` | `https://taxi.example/komichi_taxi` |
| Bath house | `partners/onsen/` | `https://bath.example/komichi_onsen` |

1. Set the partner addresses everywhere they appear, then rebuild:

   ```shell
   python3 tools/set_partners.py \
     --inn  https://inn.example \
     --taxi https://taxi.example \
     --bath https://bath.example \
     --build
   ```

   The script rewrites the `.hocon`, the generated network, the manifest's `allowed_peers`, and
   the page links, then runs the build when Node is on PATH.

2. Serve the public files with `Access-Control-Allow-Origin: *` — `agent-manifest.json`,
   `komichi_ryokan.network.json`, `links.json`, `agent-mcp.json`, `.well-known/nsdeploy*.json`.
   Nothing else needs CORS, and nothing may block framing (`bridge/action-bridge.html` is
   loaded in a hidden frame by the sites that call this one). Cloudflare Pages/Netlify `_headers`
   and Apache `.htaccess` snippets are in the skill's
   [bundle_and_hosting reference](https://github.com/cognizant-ai-labs/agentic-web/blob/main/skills/agentify-website/references/bundle_and_hosting.md).

3. Serve `runtime/sandbox-worker.js` with
   `Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'`.

4. Open the deployed inn, add a key, and check: the chat answers; the consent card appears
   before the taxi is contacted; the front desk confirms; the guest page shows the answer.

The public pages at <https://worldwideagenticweb.org> and
[`docs/agentic_websites.md`](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md)
take pull requests listing new agentic sites — publishing there is the owner's decision, not
this README's.

## 9. What is honestly not finished

* **The hold book is `localStorage`.** Two browsers are two inns. A real deployment moves
  `store.js`'s book to a small server and keeps the rest.
* **The front desk has no login.** It is a demo page on the same origin, and the README says so.
* **The partners are fictional.** Two real agentic sites with their own rules, not stand-ins
  for a taxi company.
* **Model quality is the visitor's.** The instructions are written so a small, cheap model can
  hold the line, and the demo's refusal is checked in the tests — but the site cannot make a
  weak model truthful, only make truth the cheapest path.
* **Screenshots and the two-minute video** are the author's to record; `SUBMISSION.md` has the
  script and the shot list.

## 10. Credits

* The browser runtime, the `agentify-website` skill, the HOCON build and the spec are the work
  of [Cognizant AI Lab](https://github.com/cognizant-ai-labs/agentic-web) (runtime Apache-2.0;
  see `inn/runtime/LICENSE.txt`). The runtime is copied unchanged, as the skill requires.
* Everything else here — the inn, its rules, the taxi and the bath house, the pages, the
  stores, the tests and the words — was written for this submission by Lee Yebeen.
* Code in this folder is MIT (see `LICENSE`); the runtime keeps its own licence.
