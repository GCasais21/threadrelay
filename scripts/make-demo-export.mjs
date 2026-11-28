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
  conversation("6a1f0c2e-0001-4d6e-9c11-pisco0000001", "Pisco — power architecture", "2026-03-10T10:00:00Z", [
    ["user", "For Pisco (the portable weather station), which charging options are worth considering?", "2026-03-10T10:00:00Z"],
    ["assistant", "I suggest two routes: USB-C with an MCP73831 linear charger, and Qi inductive charging with a BQ51013B receiver feeding the same 1200 mAh LiPo battery. The inductive module makes IP65 sealing easier because there is no exposed port.", "2026-03-10T10:01:00Z"],
    ["user", "I like the inductive idea because of the sealing. Let's consider the inductive module for the first prototype.", "2026-03-10T10:05:00Z"],
    ["assistant", "In that case the firmware should read the BQ51013B CHG pin on GPIO 14 to show the charging state.", "2026-03-10T10:06:00Z"],
  ]),
  conversation(
    "6a1f0c2e-0002-4d6e-9c11-pisco0000002",
    "Pisco — v1 BOM review",
    "2026-06-02T14:00:00Z",
    [
      ["user", "We are closing the Pisco v1 BOM. The cost is above budget.", "2026-06-02T14:00:00Z"],
      ["assistant", "The most expensive items are the BQ51013B Qi receiver with its coil, and the particulate sensor.", "2026-06-02T14:02:00Z"],
      ["user", "We decided to postpone inductive charging to v2. v1 ships with USB-C only, using the MCP73831. GPIO 14 is freed for the reset button.", "2026-06-02T14:10:00Z"],
      ["assistant", "Understood. I will treat v1 as having no BQ51013B; sealing the USB-C port now needs a silicone cap.", "2026-06-02T14:11:00Z"],
    ],
    {
      // Abandoned edit of the user's 3rd message — must NOT be indexed as a decision.
      alternative: {
        at: 2,
        turns: [
          ["user", "We decided to keep inductive charging in v1 and cut the particulate sensor instead.", "2026-06-02T14:08:00Z"],
          ["assistant", "OK, we keep the BQ51013B and remove the particulate sensor.", "2026-06-02T14:09:00Z"],
        ],
      },
    }
  ),
  conversation("6a1f0c2e-0003-4d6e-9c11-pisco0000003", "Pisco — sensor firmware", "2026-07-01T09:00:00Z", [
    ["user", "What sampling interval should Pisco use for the BME280?", "2026-07-01T09:00:00Z"],
    ["assistant", "One reading every 60 s in forced mode keeps the average current below 10 µA. I checked the maths, but you should measure it with the PPK2.", "2026-07-01T09:01:00Z"],
    ["user", "Decision: sample every 60 s in forced mode.", "2026-07-01T09:03:00Z"],
  ]),
  conversation("6a1f0c2e-0004-4d6e-9c11-personal00004", "Weeknight pasta recipe", "2026-05-05T19:00:00Z", [
    ["user", "How do I make a quick tomato pasta for four people?", "2026-05-05T19:00:00Z"],
    ["assistant", "Cook 400 g of spaghetti, fry two garlic cloves in olive oil, add a tin of chopped tomatoes…", "2026-05-05T19:01:00Z"],
  ]),
  conversation("6a1f0c2e-0005-4d6e-9c11-signbridge05", "SignBridge — offline LGP requirements", "2026-04-15T16:00:00Z", [
    ["user", "Requirement for SignBridge: offline mode must recognise at least 40 LGP (Portuguese Sign Language) gestures, including the full alphabet.", "2026-04-15T16:00:00Z"],
    ["assistant", "For that, the TFLite model has to ship inside the APK under app/src/main/assets/models, with the labels in gestures.json.", "2026-04-15T16:02:00Z"],
    ["user", "We decided to use TensorFlow Lite for the gesture recognition model.", "2026-04-15T16:05:00Z"],
  ]),
  conversation("6a1f0c2e-0006-4d6e-9c11-signbridge06", "SignBridge — airplane-mode tests", "2026-07-20T11:00:00Z", [
    ["user", "I tested build 0.4.2 in airplane mode: HELLO, THANK YOU, YES, NO and the letters A to J work offline. The other gestures fail without a network.", "2026-07-20T11:00:00Z"],
    ["assistant", "That suggests only some labels are bundled in the APK and the rest are downloaded. It is worth checking what assets/gestures.json contains.", "2026-07-20T11:02:00Z"],
    ["user", "We'll use MediaPipe Tasks for gesture recognition from 0.5 onwards.", "2026-07-20T11:10:00Z"],
  ]),
];

const outDir = path.join(root, "examples", "demo-export");
fs.mkdirSync(outDir, { recursive: true });
const json = JSON.stringify(convs, null, 2);
fs.writeFileSync(path.join(outDir, "conversations.json"), json + "\n");
const zip = zipSync({ "conversations.json": strToU8(json), "user.json": strToU8('{"id":"user-demo","email":"demo@example.invalid"}') }, { mtime: new Date("2026-08-01T00:00:00Z") });
fs.writeFileSync(path.join(root, "examples", "demo-export.zip"), zip);
console.log("wrote examples/demo-export/conversations.json and examples/demo-export.zip");
