// Generates FICTIONAL demo data in the ChatGPT export format: examples/demo-export/conversations.json
// and examples/demo-export.zip. Nothing here comes from a real account.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync, strToU8 } from "fflate";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const t = (iso) => Date.parse(iso) / 1000;

/** Build a ChatGPT-style conversation. `turns` is a list of [role, text, iso] or {branch:[...]} alternatives. */
function conversation(id, title, created, turns, { alternative } = {}) {
  const mapping = {};
  const rootId = `${id}-root`;
  mapping[rootId] = { id: rootId, message: null, parent: null, children: [] };
  let parent = rootId;
  let n = 0;
  const add = (p, role, text, iso) => {
    const nid = `${id}-m${++n}`;
    mapping[nid] = {
      id: nid,
      message: {
        id: nid,
        author: { role, name: null, metadata: {} },
        create_time: t(iso),
        update_time: null,
        content: { content_type: "text", parts: [text] },
        status: "finished_successfully",
        metadata: {},
      },
      parent: p,
      children: [],
    };
    mapping[p].children.push(nid);
    return nid;
  };
  // hidden system message, as in real exports
  const sys = `${id}-sys`;
  mapping[sys] = {
    id: sys,
    message: { id: sys, author: { role: "system" }, create_time: null, content: { content_type: "text", parts: [""] }, metadata: { is_visually_hidden_from_conversation: true } },
    parent: rootId,
    children: [],
  };
  mapping[rootId].children.push(sys);
  parent = sys;
  for (const [i, [role, text, iso]] of turns.entries()) {
    if (alternative && alternative.at === i) {
      // An edited message that was later abandoned: it stays in the mapping but not on the active path.
      let alt = add(parent, ...alternative.turns[0]);
      for (const tr of alternative.turns.slice(1)) alt = add(alt, ...tr);
    }
    parent = add(parent, role, text, iso);
  }
  return {
    title,
    create_time: t(created),
    update_time: t(turns.at(-1)[2]),
    mapping,
    moderation_results: [],
    current_node: parent,
    conversation_id: id,
    id,
  };
}

const convs = [
  conversation("6a1f0c2e-0001-4d6e-9c11-orchard00001", "Orchard — radio architecture", "2026-03-10T10:00:00Z", [
    ["user", "For Orchard (the solar irrigation controller), which connectivity options are worth considering?", "2026-03-10T10:00:00Z"],
    ["assistant", "I suggest two routes: Wi-Fi on the ESP32 itself, plus an SX1276 LoRa radio module for fields that are out of Wi-Fi range. LoRa reaches several kilometres at very low power.", "2026-03-10T10:01:00Z"],
    ["user", "I like LoRa for the remote fields. Let's consider the LoRa module for the first prototype.", "2026-03-10T10:05:00Z"],
    ["assistant", "In that case the firmware should initialise the SX1276 over SPI and use GPIO 14 for its DIO0 interrupt.", "2026-03-10T10:06:00Z"],
  ]),
  conversation(
    "6a1f0c2e-0002-4d6e-9c11-orchard00002",
    "Orchard — v1 BOM review",
    "2026-06-02T14:00:00Z",
    [
      ["user", "We are closing the Orchard v1 BOM. The cost is above budget.", "2026-06-02T14:00:00Z"],
      ["assistant", "The most expensive items are the SX1276 LoRa module with its antenna, and the soil EC sensor.", "2026-06-02T14:02:00Z"],
      ["user", "We decided to postpone the LoRa radio to v2. v1 ships with Wi-Fi only, on the ESP32. GPIO 14 is freed for the reset button.", "2026-06-02T14:10:00Z"],
      ["assistant", "Understood. I will treat v1 as having no SX1276; fields out of Wi-Fi range will need a repeater for now.", "2026-06-02T14:11:00Z"],
    ],
    {
      // Abandoned edit of the user's 3rd message — must NOT be indexed as a decision.
      alternative: {
        at: 2,
        turns: [
          ["user", "We decided to keep the LoRa radio in v1 and cut the soil EC sensor instead.", "2026-06-02T14:08:00Z"],
          ["assistant", "OK, we keep the SX1276 and remove the soil EC sensor.", "2026-06-02T14:09:00Z"],
        ],
      },
    }
  ),
  conversation("6a1f0c2e-0003-4d6e-9c11-orchard00003", "Orchard — sensor firmware", "2026-07-01T09:00:00Z", [
    ["user", "What sampling interval should Orchard use for the soil moisture probe?", "2026-07-01T09:00:00Z"],
    ["assistant", "One reading every 10 minutes with deep sleep in between keeps the average current below 50 µA. I checked the maths, but you should measure it on the bench.", "2026-07-01T09:01:00Z"],
    ["user", "Decision: sample every 10 minutes and deep-sleep in between.", "2026-07-01T09:03:00Z"],
  ]),
  conversation("6a1f0c2e-0004-4d6e-9c11-personal00004", "Weeknight pasta recipe", "2026-05-05T19:00:00Z", [
    ["user", "How do I make a quick tomato pasta for four people?", "2026-05-05T19:00:00Z"],
    ["assistant", "Cook 400 g of spaghetti, fry two garlic cloves in olive oil, add a tin of chopped tomatoes…", "2026-05-05T19:01:00Z"],
  ]),
  conversation("6a1f0c2e-0005-4d6e-9c11-wayfinder005", "Wayfinder — offline map requirements", "2026-04-15T16:00:00Z", [
    ["user", "Requirement for Wayfinder: offline mode must cover at least 40 trail regions, including every national park in the catalogue.", "2026-04-15T16:00:00Z"],
    ["assistant", "For that, the map tiles have to ship inside the APK under app/src/main/assets/tiles, with the list of regions in regions.json.", "2026-04-15T16:02:00Z"],
    ["user", "We decided to use MapLibre for the map renderer.", "2026-04-15T16:05:00Z"],
  ]),
  conversation("6a1f0c2e-0006-4d6e-9c11-wayfinder006", "Wayfinder — airplane-mode tests", "2026-07-20T11:00:00Z", [
    ["user", "I tested build 0.4.2 in airplane mode: trail regions R01 to R14 load offline. The other regions fail without a network.", "2026-07-20T11:00:00Z"],
    ["assistant", "That suggests only some regions are bundled in the APK and the rest are downloaded. It is worth checking what assets/regions.json contains.", "2026-07-20T11:02:00Z"],
    ["user", "We'll use the Mapbox SDK for map rendering from 0.5 onwards.", "2026-07-20T11:10:00Z"],
  ]),
];

const outDir = path.join(root, "examples", "demo-export");
fs.mkdirSync(outDir, { recursive: true });
const json = JSON.stringify(convs, null, 2);
fs.writeFileSync(path.join(outDir, "conversations.json"), json + "\n");
const zip = zipSync({ "conversations.json": strToU8(json), "user.json": strToU8('{"id":"user-demo","email":"demo@example.invalid"}') }, { mtime: new Date("2026-08-01T00:00:00Z") });
fs.writeFileSync(path.join(root, "examples", "demo-export.zip"), zip);
console.log("wrote examples/demo-export/conversations.json and examples/demo-export.zip");
