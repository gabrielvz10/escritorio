// The office's own new models: this page opens for one thing at a time (use, change, add, letterheads) and closes when it is done.
// Everything that goes to the database passes through the page of the models (Proprios), as plain text.
import { el, $, recado, dialogo, paraB64, deB64 } from "./comum.js?v=5";
import { editor } from "./editor.js?v=5"; import { usar } from "./preencher.js?v=5"; import { criarTimbre, amostra } from "./timbre.js?v=5";
const P = window.parent.Proprios, folha = $("folha"), [acao, id] = location.hash.slice(1).split("="); let timbres = [], dlg = null;
const novo = () => crypto.randomUUID().slice(0, 12), falhou = (e) => { console.error(e); recado(e.code === "permission-denied" ? "Você não tem permissão para isso." : "Não consegui. Tente de novo."); };
const lerTimbres = async () => { timbres = (await P.timbres()).map((x) => JSON.parse(x)); };
function guardarTimbre(t, dito) { const n = t.id || "timbre-" + novo(), x = { ...t, id: n }, i = timbres.findIndex((y) => y.id === n); if (i < 0) timbres.push(x); else timbres[i] = x; P.guardar(n, JSON.stringify(x), "").then(() => { if (dito) recado(dito); if (dlg) dlg.pintar(); }, falhou); return n; }
function verTimbres() {
  dlg = dialogo("timbres-dlg"); const d = dlg; d.addEventListener("close", () => { dlg = null; P.fechar(); });
  d.pintar = () => d.replaceChildren(el("div.dlg-topo", el("div", el("h2", "Timbres"), el("p.dica", "Cada modelo usa o timbre que você escolher.")), el("button.liso", { onclick: () => d.close() }, "Fechar")),
    timbres.length ? el("ul.grade", timbres.map((t) => { const m = el("div.mini.maior"), ap = el("button.liso.perigo", { onclick: () => { if (!ap.dataset.ok) { ap.dataset.ok = 1; ap.textContent = "Sim, apagar"; return; } P.apagar(t.id).then(() => { timbres = timbres.filter((x) => x.id !== t.id); recado("Timbre apagado. Os modelos já feitos continuam com ele."); if (dlg) dlg.pintar(); }, falhou); } }, "Apagar"); amostra(m, t).catch(console.error); return el("li", m, el("b", t.nome), el("div.acoes-l", el("button", { onclick: async () => { const n = await criarTimbre(t); if (n) guardarTimbre(n, "Timbre salvo. Vale para os próximos modelos."); } }, "Mudar"), ap)); })) : el("p", "Nenhum timbre ainda. Você pode enviar a sua folha timbrada ou montar uma com a sua logo."),
    el("div.dlg-pe", el("button.primary", { onclick: async () => { const t = await criarTimbre(); if (t) guardarTimbre(t, "Timbre salvo."); } }, "Adicionar timbre"))); d.pintar(); d.showModal();
}
async function mudar() {
  const lido = id ? await P.abrir(id) : null, m = lido && JSON.parse(lido.info), este = id || "proprio-" + novo(); await lerTimbres();
  await editor(folha, { modelo: m, bytes: lido && deB64(lido.docx), timbres: () => timbres, guardarTimbre, estados: P.estados, sair: () => P.fechar(),
    guardar: async (x, b) => { await P.guardar(este, JSON.stringify({ ...x, por: window.Acesso.nome || "" }), paraB64(b)); P.fechar(m ? "Mudanças salvas. Já valem para toda a equipe." : "Modelo pronto. Agora escolha o estado dele, em Modelos adicionados."); },
    apagar: async () => { try { await P.apagar(este); P.fechar("Modelo apagado."); } catch (e) { falhou(e); } } });
}
async function abrirUso() { const x = await P.abrir(id); await usar(folha, JSON.parse(x.info), deB64(x.docx), () => P.fechar()); }
folha.replaceChildren(el("div.ed", el("div.ed-topo", el("button.liso", { onclick: () => P.fechar() }, "Voltar")), el("div.ed-corpo", el("p.dica", { role: "status" }, "Abrindo…"))));
(acao === "usar" ? abrirUso() : acao === "timbres" ? lerTimbres().then(() => { folha.replaceChildren(); verTimbres(); }) : mudar()).catch((e) => { console.error(e); P.fechar("Não consegui abrir. Confira a internet e tente de novo."); });
