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
  conversation("6a1f0c2e-0001-4d6e-9c11-pisco0000001", "Pisco — arquitetura de energia", "2026-03-10T10:00:00Z", [
    ["user", "Para o Pisco (estação meteorológica portátil), que opções de carregamento faz sentido considerar?", "2026-03-10T10:00:00Z"],
    ["assistant", "Sugiro duas vias: USB-C com um carregador linear MCP73831, e carregamento indutivo Qi com um recetor BQ51013B ligado à mesma bateria LiPo de 1200 mAh. O módulo indutivo facilita a vedação IP65 porque elimina a porta exposta.", "2026-03-10T10:01:00Z"],
    ["user", "Gosto da ideia do indutivo por causa da vedação. Vamos considerar o módulo indutivo no primeiro protótipo.", "2026-03-10T10:05:00Z"],
    ["assistant", "Nesse caso o firmware deve ler o pino CHG do BQ51013B no GPIO 14 para mostrar o estado de carga.", "2026-03-10T10:06:00Z"],
  ]),
  conversation(
    "6a1f0c2e-0002-4d6e-9c11-pisco0000002",
    "Pisco — revisão da BOM v1",
    "2026-06-02T14:00:00Z",
    [
      ["user", "Estamos a fechar a BOM da v1 do Pisco. O custo está acima do previsto.", "2026-06-02T14:00:00Z"],
      ["assistant", "Os itens mais caros são o recetor Qi BQ51013B com a bobina, e o sensor de partículas.", "2026-06-02T14:02:00Z"],
      ["user", "Decidimos adiar o carregamento indutivo para a v2. Na v1 fica só USB-C com o MCP73831. O GPIO 14 fica livre para o botão de reset.", "2026-06-02T14:10:00Z"],
      ["assistant", "Entendido. Vou considerar a v1 sem BQ51013B; a vedação da porta USB-C passa a precisar de uma tampa de silicone.", "2026-06-02T14:11:00Z"],
    ],
    {
      // Abandoned edit of the user's 3rd message — must NOT be indexed as a decision.
      alternative: {
        at: 2,
        turns: [
          ["user", "Decidimos manter o carregamento indutivo na v1, cortamos o sensor de partículas.", "2026-06-02T14:08:00Z"],
          ["assistant", "Ok, mantemos o BQ51013B e retiramos o sensor de partículas.", "2026-06-02T14:09:00Z"],
        ],
      },
    }
  ),
  conversation("6a1f0c2e-0003-4d6e-9c11-pisco0000003", "Pisco — firmware dos sensores", "2026-07-01T09:00:00Z", [
    ["user", "Qual o intervalo de amostragem para o BME280 no Pisco?", "2026-07-01T09:00:00Z"],
    ["assistant", "Uma leitura a cada 60 s em modo forced mantém o consumo abaixo de 10 µA em média. Testei mentalmente o cálculo, mas convém medir com o PPK2.", "2026-07-01T09:01:00Z"],
    ["user", "Fica decidido: amostragem de 60 s em modo forced.", "2026-07-01T09:03:00Z"],
  ]),
  conversation("6a1f0c2e-0004-4d6e-9c11-personal00004", "Receita de bacalhau à Brás", "2026-05-05T19:00:00Z", [
    ["user", "Como faço bacalhau à Brás para quatro pessoas?", "2026-05-05T19:00:00Z"],
    ["assistant", "Desfie 400 g de bacalhau demolhado, frite batata palha e envolva com 6 ovos batidos…", "2026-05-05T19:01:00Z"],
  ]),
  conversation("6a1f0c2e-0005-4d6e-9c11-signbridge05", "SignBridge — requisitos offline LGP", "2026-04-15T16:00:00Z", [
    ["user", "Requisito para o SignBridge: o modo offline tem de reconhecer pelo menos 40 gestos LGP, incluindo o alfabeto completo.", "2026-04-15T16:00:00Z"],
    ["assistant", "Para isso o modelo TFLite tem de ir dentro do APK em app/src/main/assets/models e os rótulos em gestures.json.", "2026-04-15T16:02:00Z"],
    ["user", "Decidimos usar TensorFlow Lite para o modelo de reconhecimento de gestos.", "2026-04-15T16:05:00Z"],
  ]),
  conversation("6a1f0c2e-0006-4d6e-9c11-signbridge06", "SignBridge — testes em modo avião", "2026-07-20T11:00:00Z", [
    ["user", "Testei a build 0.4.2 em modo avião: funcionam offline OLÁ, OBRIGADO, SIM, NÃO e as letras A a J do alfabeto. Os restantes gestos falham sem rede.", "2026-07-20T11:00:00Z"],
    ["assistant", "Isso sugere que só parte dos rótulos está no APK; o resto pode estar a ser descarregado. Vale a pena confirmar o conteúdo de assets/gestures.json.", "2026-07-20T11:02:00Z"],
    ["user", "Vamos usar MediaPipe Tasks para o reconhecimento de gestos a partir da 0.5.", "2026-07-20T11:10:00Z"],
  ]),
];

const outDir = path.join(root, "examples", "demo-export");
fs.mkdirSync(outDir, { recursive: true });
const json = JSON.stringify(convs, null, 2);
fs.writeFileSync(path.join(outDir, "conversations.json"), json + "\n");
const zip = zipSync({ "conversations.json": strToU8(json), "user.json": strToU8('{"id":"user-demo","email":"demo@example.invalid"}') }, { mtime: new Date("2026-08-01T00:00:00Z") });
fs.writeFileSync(path.join(root, "examples", "demo-export.zip"), zip);
console.log("wrote examples/demo-export/conversations.json and examples/demo-export.zip");
