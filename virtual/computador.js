// The computers in the office: a browser that runs on the internet (Hyperbeam) and shows inside the panel.
// The key lives in the Cloudflare worker, never here. This page only asks it to turn a computer on.
import { $, estado } from "./comum.js";

const SERVICO = "https://computadores.letzteanweisungen.workers.dev/"; // the worker's address (not a secret)
const PRONTOS = []; // computers that turn on (1 to 4); any other says "Em desenvolvimento". All off for now
const AVISAR = 1800; // minutes left in the free month from which it is worth saying

const MOTIVOS = {
  equipe: "O computador é só para a equipe do escritório.",
  limite: "As horas grátis deste mês acabaram. O computador volta no dia 1º.",
  cheio: "Já tem computadores demais ligados. Espere um minuto e tente de novo.",
  "sem-chave": "Falta guardar a chave da Hyperbeam na Cloudflare.",
  "chave-errada": "A Hyperbeam não aceitou a chave guardada na Cloudflare.",
  internet: "Não consegui ligar o computador. Verifique a internet e tente de novo.",
  falhou: "O computador não ligou. Tente de novo daqui a pouco."
};
const DESLIGOU = { inactive: "O computador desligou porque ficou 15 minutos parado.", absolute: "O computador desligou depois de muito tempo ligado." };

let vez = 0, hb = null, atual = null, espera = null;
const caixa = () => $("pc-navegador");
function mensagem(titulo, texto, botao) {
  $("pc-msg").hidden = false; $("pc-msg-titulo").textContent = titulo; $("pc-msg-texto").textContent = texto || "";
  $("pc-ligar").hidden = !botao; if (botao) $("pc-ligar").textContent = botao;
}
function soltar() { clearTimeout(espera); if (hb) { try { hb.destroy(); } catch (e) {} hb = null; } caixa().replaceChildren(); $("pc-info").textContent = ""; }

export function desligar() { vez++; atual = null; soltar(); $("pc").classList.remove("ligado"); }

export async function ligar(n) {
  desligar(); const eu = vez, valeu = () => eu === vez; atual = n;
  if (!SERVICO || !PRONTOS.includes(n)) { mensagem("Em desenvolvimento", "O computador ainda não está funcionando. Em breve você vai poder usar por aqui."); return; }
  $("pc").classList.add("ligado"); mensagem("Ligando o computador…", "Leva alguns segundos.");
  const erro = (m) => { if (!valeu()) return; soltar(); mensagem("O computador não ligou", MOTIVOS[m] || MOTIVOS.falhou, m === "limite" || m === "equipe" ? null : "Tentar de novo"); };
  let d;
  try {
    const cracha = await estado.usuario.getIdToken();
    const r = await fetch(SERVICO, { method: "POST", headers: { Authorization: "Bearer " + cracha, "Content-Type": "application/json" }, body: JSON.stringify({ computador: n }), signal: AbortSignal.timeout(40000) });
    d = await r.json(); if (!r.ok) { erro(d.motivo); return; }
  } catch (e) { erro("internet"); return; }
  if (!valeu()) return; // got up meanwhile: with nobody connected it turns itself off in a minute
  try {
    const { default: Hyperbeam } = await import("./hyperbeam.js"); if (!valeu()) return;
    const div = document.createElement("div"); caixa().replaceChildren(div);
    const h = await Hyperbeam(div, d.endereco, {
      timeout: 20000,
      onDisconnect: (e) => { if (!valeu()) return; soltar(); mensagem("Computador desligado", DESLIGOU[e.type] || "A ligação com o computador caiu.", "Ligar de novo"); },
      onCloseWarning: (e) => { if (valeu()) $("pc-info").textContent = e.deadline ? (e.type === "inactive" ? "Vai desligar em 1 minuto por falta de uso" : "Vai desligar em 1 minuto") : restantes(d.restam); }
    });
    if (!valeu()) { h.destroy(); return; }
    hb = h; $("pc-msg").hidden = true; $("pc-info").textContent = restantes(d.restam); ajustar();
  } catch (e) { erro("internet"); }
}
const restantes = (min) => (min < AVISAR ? "Restam " + (min >= 120 ? Math.floor(min / 60) + " horas" : min + " minutos") + " grátis neste mês" : "");

// Same shape as the panel, so there are no black bars and the letters stay sharp.
function ajustar() {
  if (!hb) return; const r = caixa().getBoundingClientRect(); if (r.width < 10 || r.height < 10) return;
  const k = Math.min(1, Math.sqrt((hb.maxArea || 921600) / (r.width * r.height))), lado = (v) => Math.max(256, Math.floor(v * k));
  try { hb.resize(lado(r.width), lado(r.height)); } catch (e) {}
}
addEventListener("resize", () => { clearTimeout(espera); espera = setTimeout(ajustar, 400); });
document.addEventListener("click", (e) => { if (e.target && e.target.id === "pc-ligar" && atual) ligar(atual); });
