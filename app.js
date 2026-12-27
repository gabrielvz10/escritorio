// The main page: login, the menu and what only the office's owner controls (team and settings).
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, setDoc, updateDoc, deleteDoc, getDocs, onSnapshot, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, fs } from "./nuvem.js?v=10";
import { diaDe } from "./avisos-calculo.js?v=11";
import { criarAvisos, SINO } from "./avisos.js?v=11";

const $ = (id) => document.getElementById(id), hoje = () => diaDe(new Date());
export function el(tag, o, ...filhos) { // el("p.dica", { onclick }, "text", otherElement)
  const [t, ...cls] = tag.split("."), e = document.createElement(t); if (cls.length) e.className = cls.join(" ");
  if (o != null && (typeof o !== "object" || o instanceof Node || Array.isArray(o))) { filhos.unshift(o); o = null; }
  for (const [k, v] of Object.entries(o || {})) if (k in e && k !== "list" && k !== "form") e[k] = v; else e.setAttribute(k, v);
  e.append(...filhos.flat().filter((f) => f != null && f !== false)); if (t === "button" && !(o && o.type)) e.type = "button"; return e;
}
const svg = (d) => { const s = document.createElement("span"); s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; return s.firstChild; };
let tT; function recado(m, ms = 3500) { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tT); tT = setTimeout(() => ($("toast").hidden = true), ms); }
async function copiar(t, ok) { try { await navigator.clipboard.writeText(t); recado(ok); } catch (e) { recado("O navegador não deixou copiar. Selecione o texto e copie."); } }
let nCampo = 0; const campo = (rot, c, dica) => { c.id = c.id || "c" + ++nCampo; return el("div.campo", el("label", { htmlFor: c.id }, rot), c, dica && el("p.dica", dica)); };
const erroBox = () => el("p.erro", { hidden: true, role: "alert" }), mostrarErro = (b, m, foco) => { b.textContent = m; b.hidden = !m; if (foco) foco.focus(); };
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e), semDr = (n) => (n || "").trim().replace(/^dra?\.?\s+/i, ""), primeiro = (n) => semDr(n).split(/\s+/)[0], inicial = (n) => (semDr(n) || "?")[0].toUpperCase();

// ---------- the tools ----------
const VER = ["Não acessa", "Só vê", "Vê e mexe"], USA = ["Não acessa", null, "Usa"];
const TOOLS = [
  ["virtual", "Virtual", '<circle cx="8" cy="7" r="2.6"/><circle cx="16.5" cy="8.5" r="2.2"/><path d="M3.5 19v-1.2A3.8 3.8 0 0 1 7.3 14h1.4a3.8 3.8 0 0 1 3.8 3.8V19M13 19v-.8a3.2 3.2 0 0 1 3.2-3.2h.6a3.2 3.2 0 0 1 3.2 3.2v.8"/>', ["Não acessa", "Só compartilha a tela", "Com bonequinhos", "Usa os dois"]],
  ["agenda", "Agenda", '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2"/>', VER],
  ["custodias", "Custódias", '<path d="M12 3v18M5 21h14M7 7h10M7 7l-3 7a3 3 0 0 0 6 0L7 7zm10 0-3 7a3 3 0 0 0 6 0l-3-7z"/>', VER],
  ["prazos", "Prazos", '<circle cx="12" cy="13" r="8"/><path d="M12 8.500V13l3 2M9 2.500h6"/>', VER],
  ["raiox", "Raio-X do crime", '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6M11 8v6"/>', USA],
  ["documentos", "Gerador de contratos", '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>', USA],
  ["pix", "Gerar Pix", '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>', USA],
  ["pdf", "Gerar PDF", '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>', USA],
  ["cobrancas", "Minhas cobranças", '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>', USA, "Cobranças"],
  ["ganhos", "Meus ganhos", '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', USA, "Ganhos"],
].map(([id, nome, d, niveis, curto]) => ({ id, nome, d, niveis, curto }));
const PESSOAL = ["cobrancas", "ganhos"];
// Audiência: sharing the screen without the 3D office. It has no line of its own in Equipe: it follows the Virtual one.
// virtual = 1 is only Audiência, 2 is only the 3D office, and 2 with audiencia = 1 is both (kept apart, so the database rules stay the same).
const AUDIENCIA = { id: "audiencia", nome: "Audiência", d: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M12 13.5V8M9.5 10 12 7.5 14.5 10"/>' };
const ABAS = TOOLS.flatMap((t) => (t.id === "virtual" ? [t, AUDIENCIA] : [t]));
const PAGINAS = [
  ["avisos", "Avisos", SINO], ["equipe", "Equipe", '<circle cx="9" cy="8" r="3.2"/><path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M17 8v6M20 11h-6"/>'],
  ["ajustes", "Ajustes", '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'],
].map(([id, nome, d]) => ({ id, nome, d }));
const TODAS = Object.fromEntries(TOOLS.map((t) => [t.id, 2]).concat([["audiencia", 1]])), NADA = Object.fromEntries(ABAS.map((t) => [t.id, 0]));
const FUNCOES = [
  ["audiencias", "Só faz audiências", { ...NADA, virtual: 1, audiencia: 1 }],
  ["advogado", "Advogado(a)", { ...TODAS }],
  ["assistente", "Assistente", { ...TODAS, raiox: 0, ganhos: 0 }],
  ["estagio", "Estagiário(a)", { ...TODAS, agenda: 1, custodias: 1, prazos: 1, pix: 0, cobrancas: 0, ganhos: 0 }],
];
const VERSAO = "?v=23"; // raise together with v= in index.html and virtual/index.html, so browsers drop the old files
const alvoDe = (id) => (id === "audiencia" ? "virtual/compartilhar.html" : id + "/index.html") + VERSAO;
const nivel = (p, f) => (!p ? 0 : p.papel === "dono" ? 2 : f === "audiencia" && nivel(p, "virtual") === 1 ? 1 : Number((p.pode || {})[f]) || 0);

// ---------- who is here ----------
let eu = null, esc = null, equipe = [], prazos = [], soltarPrazos = null, aberto = "", chave = "", parar = [], entrada = 0, faltaEquipe = false;
const dono = () => !!eu && eu.papel === "dono";
const avisos = criarAvisos({ el, svg, fs, auth, dialogo: (m) => dialogo(m), cabeca: (...a) => cabeca(...a), campo, recado, abrir: (id) => abrir(id), estado: () => ({ eu, esc, equipe }) });
const soltar = () => { parar.forEach((f) => f()); parar = []; if (soltarPrazos) soltarPrazos(); soltarPrazos = null; prazos = []; avisos.soltar(); };
const falhou = (e) => { console.error(e); recado(e && e.code === "permission-denied" ? "Você não tem permissão para mudar isso." : "Não consegui salvar. Verifique a internet e tente de novo."); };

onAuthStateChanged(auth, (u) => {
  soltar(); eu = esc = null; equipe = []; faltaEquipe = false; aberto = chave = ""; const vez = ++entrada;
  if (!u) { if (window.escritorioTransmissao) window.escritorioTransmissao.parar(); sessionStorage.removeItem("escritorio-acesso"); $("quadro").src = "about:blank"; telaEntrar(); return; }
  const email = (u.email || "").toLowerCase(); let criando = false;
  const demora = setTimeout(() => { if (vez === entrada && !eu) porta(el("div.cartao", el("h1", "Está demorando para abrir"), el("p", "Confira a internet e tente de novo."), el("button.prim", { onclick: () => location.reload() }, "Tentar de novo"))); }, 15000);
  parar.push(onSnapshot(doc(fs, "acessos", email), { includeMetadataChanges: true }, async (s) => {
    if (vez !== entrada) return;
    if (!s.exists()) {
      if (s.metadata.fromCache || criando) return; criando = true; clearTimeout(demora);
      const ok = await criarFicha(u, email); if (ok || eu || vez !== entrada) return; // when it works, this same listener runs again with the new record
      eu = { externo: true, nome: u.displayName || email, curto: primeiro(u.displayName || email), email, pode: { ...NADA, cobrancas: 2, ganhos: 2 } }; equipe = [eu]; esc = {}; pronto(); return; // outside the team: only their own charges and earnings, as before
    }
    clearTimeout(demora); const novo = s.data(), primeira = !eu;
    if (novo.ativo !== true) { soltar(); eu = null; if (window.escritorioTransmissao) window.escritorioTransmissao.parar(); $("quadro").src = "about:blank"; telaFora(u); return; }
    eu = { ...novo, email };
    if (!primeira) { pronto(); return; }
    equipe = [eu]; esc = null; if (novo.uid !== u.uid || !novo.entrou) updateDoc(doc(fs, "acessos", email), { entrou: novo.entrou || new Date().toISOString(), uid: u.uid }).catch(console.error);
    parar.push(onSnapshot(doc(fs, "escritorio", "ajustes"), (x) => { if (!x.exists() && x.metadata.fromCache) return; esc = x.data() || {}; pronto(); if (dono() && !esc.equipeMontada) montarEquipe(); }, (e) => { console.error(e); esc = {}; pronto(); }));
    if (["agenda", "custodias", "prazos"].some((f) => nivel(eu, f))) { faltaEquipe = true; parar.push(onSnapshot(collection(fs, "acessos"), (x) => { if (!x.docs.length) return; faltaEquipe = false; equipe = x.docs.map((d) => ({ ...d.data(), email: d.id })).sort((a, b) => (b.papel === "dono") - (a.papel === "dono") || a.nome.localeCompare(b.nome)); pronto(); }, (e) => { console.error(e); faltaEquipe = false; pronto(); })); }
  }, (e) => { clearTimeout(demora); console.error(e); porta(el("div.cartao", el("h1", "O escritório ainda não abriu"), el("p", e.code === "permission-denied" ? "Falta publicar as regras novas no Firebase. Depois, recarregue esta página." : "Não consegui falar com o banco de dados. Verifique a internet."), el("button.prim", { onclick: () => location.reload() }, "Tentar de novo"))); }));
});

// First time after the update: whoever already used the office gets a record with exactly what they had. The database rules only accept it from them.
async function criarFicha(u, email) {
  const nome = u.displayName || email.split("@")[0], agora = new Date().toISOString(), base = { email, nome, curto: primeiro(nome), funcao: "", pode: TODAS, ativo: true, ranking: false, uid: u.uid, entrou: agora, criadoEm: agora, telegram: null };
  for (const x of [{ papel: "dono", tudo: true, ranking: true }, { papel: "equipe", tudo: true }, { papel: "equipe", tudo: false }]) {
    const conhecido = (await quemEra(email)) || {}, ref = doc(fs, "acessos", email);
    try { await runTransaction(fs, async (t) => { t.set(ref, { ...base, ...x, ...(conhecido.nome ? { nome: conhecido.nome, curto: primeiro(conhecido.nome), ranking: conhecido.ranking } : {}) }); }); return true; } catch (e) { if (!e || e.code !== "permission-denied") { console.error(e); return false; } }
  }
  return false;
}
// The team before this page existed, by a fingerprint of the e-mail (this file is public): name, edits everyone's records, is in the ranking.
const ANTES = {"496bf034d176af2ab814bfcf39a2a447":["Gabriel",true,true],"b1a35b55802d05cdb1ab98ddd7dd152d":["Eduardo",false,true],"b74b9e7490ce4f7d927b81948ecc4cfc":["Lucas",true,true],"bd45c74b00967f8a0235656cb74799a7":["Dr. Rafael",true,false]};
async function quemEra(email) { const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("escritorio:" + email)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32), a = ANTES[h]; return a ? { nome: a[0], tudo: a[1], ranking: a[2] } : null; }
// The owner opens it once and the whole team is already on the list: the e-mails come from what each one registered.
let montando = false;
async function montarEquipe() {
  if (montando) return; montando = true;
  try {
    const [c, k, a, ja] = await Promise.all(["custodias", "compromissos", "agenda-cobrancas", "acessos"].map((n) => getDocs(collection(fs, n)))), tem = new Set(ja.docs.map((d) => d.id));
    const emails = new Set([...c.docs, ...k.docs].flatMap((d) => [d.data().criadoPor, d.data().atualizadoPor]).concat(a.docs.map((d) => d.data().donoEmail)).filter((e) => typeof e === "string" && e.includes("@")).map((e) => e.toLowerCase()));
    for (const email of emails) { const q = !tem.has(email) && (await quemEra(email)); if (q) await setDoc(doc(fs, "acessos", email), { email, nome: q.nome, curto: primeiro(q.nome), funcao: "", papel: "equipe", pode: TODAS, tudo: q.tudo, ranking: q.ranking, ativo: true, entrou: "antes", uid: "", criadoEm: new Date().toISOString(), telegram: null }); }
    await setDoc(doc(fs, "escritorio", "ajustes"), { equipeMontada: true }, { merge: true });
  } catch (e) { console.error(e); } montando = false;
}

const ativos = () => equipe.filter((p) => p.ativo !== false);
window.sistemaEquipe = () => ativos().map((p) => ({ uid: p.uid || "", nome: p.nome || p.curto, ve: nivel(p, "virtual") > 0 })); // who can be chosen to watch a broadcast
function pronto() {
  if (!eu || !esc || faltaEquipe) return;
  const nomes = (l) => [...new Set(l.map((p) => p.curto || primeiro(p.nome)))];
  const ranking = Object.values(ANTES).filter((a) => a[2] && !equipe.some((p) => p.curto === a[0] && p.ranking === false)).map((a) => a[0]);
  sessionStorage.setItem("escritorio-acesso", JSON.stringify({ nome: eu.curto || primeiro(eu.nome), dono: dono(), tudo: !!eu.tudo, pode: eu.pode, equipe: nomes(ativos().filter((p) => nivel(p, "prazos") === 2)), ranking: ranking.concat(nomes(equipe.filter((p) => p.ranking && !ranking.includes(p.curto)))), fecham: ranking.filter((n) => !equipe.some((p) => p.curto === n && p.ativo === false)).concat(nomes(ativos().filter((p) => p.ranking && !ranking.includes(p.curto)))) }));
  $("porta").hidden = true; $("app").hidden = false; olharPrazos(); menu(); faixa();
  const nova = JSON.stringify([eu.papel, eu.pode, eu.tudo]), mudou = chave && nova !== chave; chave = nova;
  if (!aberto) { let i = location.hash.slice(1); if (!i) try { i = localStorage.getItem("escritorio-app") || ""; } catch (e) {} abrir(i); }
  else if (mudou) { if (!ehPagina(aberto)) $("quadro").src = "about:blank"; abrir(aberto, true); }
  else if (aberto === "avisos") avisos.atualizar();
  else if (aberto === "equipe" && !document.querySelector("dialog[open]")) desenhar(); // Ajustes is never redrawn: it would throw away what is being typed
}
// Deadlines that are late or end today: counted on the menu and said on top of the other screens.
function olharPrazos() {
  const pode = nivel(eu, "prazos") > 0; if (pode === !!soltarPrazos) return;
  if (!pode) { soltarPrazos(); soltarPrazos = null; prazos = []; return; }
  soltarPrazos = onSnapshot(collection(fs, "prazos"), (x) => { prazos = x.docs.map((d) => d.data()).filter((p) => p.dia && !p.cumprido); if (eu) { menu(); faixa(); } }, console.error);
}
const urgentes = () => [prazos.filter((p) => p.dia < hoje()).length, prazos.filter((p) => p.dia === hoje()).length], ehPagina = (id) => PAGINAS.some((p) => p.id === id);
const podeAbrir = (id) => ABAS.some((t) => t.id === id) ? nivel(eu, id) > (id === "virtual" ? 1 : 0) : id === "avisos" ? !eu.externo && ["prazos", "custodias", "cobrancas"].some((f) => nivel(eu, f) > 0) : ehPagina(id) && dono();
function menu() {
  const urg = urgentes().reduce((a, b) => a + b, 0);
  const botao = (x) => el("button.item", { onclick: () => abrir(x.id), "data-app": x.id }, svg(x.d), x.curto ? el("span", el("span.so-pc", x.nome), el("span.so-cel", x.curto)) : el("span", x.nome), x.id === "prazos" && urg > 0 && el("i.conta", { ariaLabel: urg + (urg === 1 ? " prazo urgente" : " prazos urgentes") }, String(urg)));
  const pode = ABAS.filter((t) => podeAbrir(t.id)), a = pode.filter((t) => !PESSOAL.includes(t.id)).concat(PAGINAS.filter((p) => p.id === "avisos" && podeAbrir(p.id))).map(botao), b = pode.filter((t) => PESSOAL.includes(t.id)).map(botao), c = PAGINAS.filter((p) => p.id !== "avisos" && podeAbrir(p.id)).map(botao), todos = [...a, ...b, ...c];
  const barra = [podeAbrir("virtual") ? "virtual" : "audiencia", "agenda", "custodias", "prazos", "cobrancas"].map((id) => todos.find((x) => x.dataset.app === id)).filter(Boolean); [...barra, ...todos.filter((x) => !barra.includes(x))].slice(0, 5).forEach((x) => x.classList.add("na-barra"));
  const por = (id, t, l) => $(id).replaceChildren(...(l.length ? [el("div.lbl", t), ...l] : [])); por("menu-ferramentas", "Escritório", a); por("menu-pessoal", "Pessoal", b); por("menu-admin", "Administração", c);
  $("nome-user").textContent = eu.nome; $("email-user").textContent = eu.email; $("av").textContent = inicial(eu.nome); marcar();
}
const marcar = () => document.querySelectorAll(".item[data-app]").forEach((b) => b.setAttribute("aria-current", b.dataset.app === aberto ? "page" : "false"));
function faixa() {
  const f = $("faixa"), [at, hj] = urgentes(), n = (q, um, varios) => q + " " + (q === 1 ? um : varios), tem = aberto !== "prazos" && at + hj > 0;
  f.hidden = !tem; $("app").classList.toggle("avisado", tem); if (!tem) return;
  f.replaceChildren([at && n(at, "prazo atrasado", "prazos atrasados"), hj && (at ? n(hj, "vence hoje", "vencem hoje") : n(hj, "prazo vence hoje", "prazos vencem hoje"))].filter(Boolean).join(" e ") + ".", el("button", { onclick: () => abrir("prazos") }, "Ver prazos"));
}
function abrir(id, forcar) {
  menuAberto(false); if (id === "virtual" && !podeAbrir(id)) id = "audiencia"; if (!podeAbrir(id)) id = (["custodias", ...ABAS.map((t) => t.id)].find(podeAbrir)) || "nada";
  if (id === aberto && !forcar) return; aberto = id; marcar(); faixa(); history.replaceState(null, "", "#" + id); try { localStorage.setItem("escritorio-app", id); } catch (e) {}
  const tool = ABAS.some((t) => t.id === id), alvo = tool && alvoDe(id); $("quadro").hidden = !tool; $("pagina").hidden = tool; $("palco").scrollTop = 0;
  if (tool) { if (!$("quadro").src.endsWith("/" + alvo)) $("quadro").src = alvo; $("pagina").replaceChildren(); } else { $("quadro").src = "about:blank"; desenhar(); }
}
addEventListener("hashchange", () => eu && esc && abrir(location.hash.slice(1)));
function desenhar() { const p = { avisos: avisos.pagina, equipe: pgEquipe, ajustes: pgAjustes, nada: pgNada }[aberto], y = $("palco").scrollTop; $("pagina").replaceChildren(el("div.pagina", ...p())); $("palco").scrollTop = y; }
function menuAberto(v) { $("side").classList.toggle("aberto", v); $("mais").setAttribute("aria-expanded", v); $("mais").replaceChildren(svg(v ? '<path d="M6 6l12 12M18 6L6 18"/>' : '<path d="M4 7h16M4 12h16M4 17h16"/>'), el("span", v ? "Fechar" : "Mais")); }
$("mais").addEventListener("click", () => menuAberto(!$("side").classList.contains("aberto"))); menuAberto(false);
document.addEventListener("click", (e) => { if ($("side").classList.contains("aberto") && !e.target.closest("#side")) menuAberto(false); });

// ---------- light and dark ----------
function tema(t) { document.documentElement.setAttribute("data-tema", t); try { localStorage.setItem("escritorio-tema", t); $("quadro").contentDocument.documentElement.setAttribute("data-tema", t); } catch (e) {} $("btn-tema").textContent = t === "escuro" ? "Tela clara" : "Tela escura"; }
$("btn-tema").addEventListener("click", () => tema(document.documentElement.getAttribute("data-tema") === "escuro" ? "claro" : "escuro")); tema(document.documentElement.getAttribute("data-tema"));
const sairDaConta = () => { if (window.escritorioTransmissao) window.escritorioTransmissao.parar(); history.replaceState(null, "", location.pathname); return signOut(auth); };
$("btn-sair").addEventListener("click", sairDaConta);

// ---------- entering ----------
const G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
const porta = (...x) => { $("app").hidden = true; $("porta").hidden = false; $("porta").replaceChildren(...x); };
const provider = new GoogleAuthProvider(); provider.setCustomParameters({ prompt: "select_account" });
const marcaPorta = () => el("div.marca", el("img", { src: "logo.png", alt: "" }), el("b", "Rafael Grubert"), el("small", "Advocacia"));
function telaEntrar(erro) {
  const er = erroBox(), g = el("button.google", { onclick: async () => {
    mostrarErro(er, ""); try { await signInWithPopup(auth, provider); } catch (e) {
      const c = e && e.code; if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return;
      if (c === "auth/popup-blocked" || c === "auth/operation-not-supported-in-this-environment") try { return await signInWithRedirect(auth, provider); } catch (x) { e = x; }
      mostrarErro(er, e && e.code === "auth/network-request-failed" ? "Sem internet. Confira a conexão e tente de novo." : "Não consegui entrar. Tente de novo.");
    } } }); g.innerHTML = G; g.append("Entrar com o Google");
  porta(el("div.cartao.entrar", marcaPorta(), el("h1", "Sistema do escritório"), el("p.dica", "Entre com a sua conta do Google."), g, er)); if (erro) mostrarErro(er, erro);
}
getRedirectResult(auth).catch(() => telaEntrar("Não consegui entrar. Tente de novo."));
function telaFora(u) { porta(el("div.cartao.entrar", marcaPorta(), el("h1", "Este e-mail não tem mais acesso"), el("p.dica", u.email), el("p", "Se for engano, fale com quem administra o escritório."), el("button", { onclick: sairDaConta }, "Usar outro e-mail"))); }
function dialogo(miolo) { const d = el("dialog", { tabIndex: -1 }, miolo); d.addEventListener("close", () => { d.remove(); if (eu && aberto === "equipe") desenhar(); }); document.body.append(d); d.showModal(); return d; }
const cabeca = (t, p, b) => el("div.cabeca", el("div", el("h1", t), p && el("p", p)), b);

// ---------- team (only the owner) ----------
function resumo(p) {
  if (p.papel === "dono") return "Administra o escritório. Pode tudo.";
  const de = (n, t) => { const l = TOOLS.filter((x) => x.id !== "virtual" && nivel(p, x.id) === n).map((x) => x.nome); return l.length ? t + l.join(", ") : ""; }, v = nivel(p, "virtual"), so = [v === 1 && "Só compartilha a tela", v === 2 && (nivel(p, "audiencia") ? "Audiência e virtual com bonequinhos" : "Virtual com bonequinhos"), TOOLS.every((x) => x.id === "virtual" || nivel(p, x.id) === 2) ? "Usa todas as ferramentas" : de(2, "Usa: "), de(1, "Só vê: ")].filter(Boolean);
  const mexe = ["agenda", "custodias"].some((f) => nivel(p, f) === 2) && (p.tudo ? "Edita também o que os outros cadastraram" : "Edita só o que cadastrou");
  return so.concat(mexe || []).join(". ") + (so.length ? "." : "Sem acesso a nada.");
}
function pgEquipe() {
  return [cabeca("Equipe", "Só entra no escritório quem está nesta lista.", el("button.prim", { onclick: () => editarPessoa() }, "Adicionar pessoa")),
    el("div.bloco", el("div", ativos().map((p) => el("div.pessoa", el("div.av", inicial(p.nome)), el("div.quem", el("b", p.nome + (p.email === eu.email ? " (você)" : "")), el("small", p.email), el("small", p.entrou ? "Já entrou no sistema" : "Ainda não entrou")),
      el("small.pode", resumo(p)), el("div.acoes", p.papel !== "dono" ? [!p.entrou && el("button", { onclick: () => convite(p) }, "Convidar"), el("button", { onclick: () => editarPessoa(p) }, "Mudar")] : null)))))];
}
function convite(p) {
  const t = "Olá, " + (p.curto || primeiro(p.nome)) + "! Você já tem acesso ao sistema do escritório.\n\nAbra " + location.href.split(/[?#]/)[0].replace(/index\.html$/, "") + " e entre com o Google usando o e-mail " + p.email + "." + (nivel(p, "virtual") === 1 ? "\n\nPara compartilhar a tela da audiência, entre pelo computador." : "");
  const d = dialogo(el("div.miolo", el("h2", "Convide " + (p.curto || primeiro(p.nome))), el("p.dica", "O acesso já está liberado. É só mandar esta mensagem."), el("div.convite", t), el("div.acoes", el("button.prim", { onclick: () => copiar(t, "Convite copiado.") }, "Copiar convite"), el("a.bt", { href: "https://wa.me/?text=" + encodeURIComponent(t), target: "_blank", rel: "noopener" }, "Mandar no WhatsApp"), el("button", { onclick: () => d.close() }, "Fechar"))));
}
const tirarBoneco = (p) => (p.uid ? Promise.all(["escritorio-virtual", "escritorio-virtual-fotos"].map((k) => deleteDoc(doc(fs, k, p.uid)))) : Promise.resolve()).catch(console.error);
function editarPessoa(p) {
  const nome = el("input", { value: p ? p.nome : "", placeholder: "Ex.: Bruno Lima" }), email = el("input", { type: "email", value: p ? p.email : "", disabled: !!p, placeholder: "Ex.: bruno@gmail.com" }), er = erroBox();
  let func = p ? p.funcao || "" : "", pode = p ? Object.fromEntries(ABAS.map((t) => [t.id, nivel(p, t.id)])) : { ...NADA };
  const marcado = (id) => (id === "virtual" && pode.virtual === 2 && pode.audiencia ? 3 : pode[id]), escolher = (id, i) => { pode[id] = Math.min(i, 2); if (id === "virtual") pode.audiencia = i === 1 || i === 3 ? 1 : 0; };
  const sel = el("select", { onchange: () => { func = sel.value; const f = FUNCOES.find((x) => x[0] === func); if (f) pode = { ...f[2] }; pintar(); } }, el("option", { value: "" }, p ? "Escolhido um por um" : "Escolher um por um"), FUNCOES.map(([v, t]) => el("option", { value: v }, t))); sel.value = func;
  const chave = (t, d, v) => { const i = el("input", { type: "checkbox", role: "switch", checked: v }); return { i, l: el("label.chave", el("span", el("b", t), el("small", d)), i) }; };
  const tudo = chave("Mexer no que é dos outros", "Edita e exclui custódias e compromissos que outra pessoa cadastrou.", !!(p && p.tudo)), rank = chave("Aparecer no ranking", "Entra na lista de quem fechou a custódia.", !!(p && p.ranking));
  const lista = el("div"), ver = () => { tudo.l.hidden = pode.agenda !== 2 && pode.custodias !== 2; rank.l.hidden = !pode.custodias; };
  const linha = (t) => el("div.perm" + (t.id === "virtual" ? ".alta" : ""), el("span", t.nome, t.id === "agenda" && el("small", "Mostra também custódias, prazos e vencimentos"), PESSOAL.includes(t.id) && el("small", "Cada pessoa só vê os próprios")), el("div.seg", { role: "radiogroup", ariaLabel: t.nome }, t.niveis.map((n, i) => n && el("label", el("input", { type: "radio", name: "p-" + t.id, checked: marcado(t.id) === i, onchange: () => { escolher(t.id, i); func = sel.value = ""; ver(); } }), n))));
  const pintar = () => { lista.replaceChildren(...TOOLS.map(linha)); ver(); };
  pintar(); const salvar = el("button.prim", { type: "submit" }, p ? "Salvar" : "Adicionar à equipe");
  const d = dialogo(el("form", { noValidate: true, onsubmit: async (e) => {
    e.preventDefault(); const em = email.value.trim().toLowerCase(), nm = nome.value.trim().replace(/\s+/g, " "); if (!nm) return mostrarErro(er, "Escreva o nome da pessoa.", nome); if (!emailOk(em)) return mostrarErro(er, "Escreva o e-mail completo. Exemplo: bruno@gmail.com", email);
    const ja = equipe.find((x) => x.email === em); if (!p && ja && ja.ativo !== false) return mostrarErro(er, "Este e-mail já está na equipe.", email); if (TOOLS.every((t) => !pode[t.id])) return mostrarErro(er, "Escolha pelo menos uma coisa que esta pessoa pode usar.");
    const repete = (c) => equipe.some((x) => x.email !== em && (x.curto || "").toLowerCase() === c.toLowerCase()), curto = p && p.curto ? p.curto : repete(primeiro(nm)) ? semDr(nm) : primeiro(nm); // two people with the same first name: the second one goes by the full name
    if (repete(curto)) return mostrarErro(er, "Já existe alguém com este nome. Escreva também o sobrenome.", nome);
    const novo = { email: em, nome: nm, curto, funcao: func, papel: "equipe", pode, tudo: !tudo.l.hidden && tudo.i.checked, ranking: !rank.l.hidden && rank.i.checked, ativo: true }; salvar.disabled = true;
    try {
      if (p || ja) await updateDoc(doc(fs, "acessos", em), novo); else await setDoc(doc(fs, "acessos", em), { ...novo, entrou: "", uid: "", telegram: null, criadoEm: new Date().toISOString() });
      if (p && nivel(p, "virtual") === 2 && pode.virtual < 2) await tirarBoneco(p);
      d.close(); if (p) recado("Mudanças salvas. Já estão valendo."); else convite(novo);
    } catch (x) { console.error(x); salvar.disabled = false; mostrarErro(er, "Não consegui salvar. Verifique a internet e tente de novo."); }
  } }, el("h2", p ? "Mudar " + p.nome : "Adicionar pessoa"), el("div.linha", campo("Nome", nome), campo("E-mail do Google", email)), campo("O que essa pessoa faz", sel, "Escolha um tipo pronto e ajuste abaixo se quiser."), lista, tudo.l, rank.l, er,
    el("div.acoes", salvar, el("button", { onclick: () => d.close() }, "Cancelar"), p && el("button.perigo", { onclick: (e) => { const b = e.target; if (!b.dataset.certeza) { b.dataset.certeza = 1; b.textContent = "Sim, tirar " + (p.curto || primeiro(p.nome)) + " da equipe"; return; } updateDoc(doc(fs, "acessos", p.email), { ativo: false, telegram: null }).then(async () => { await tirarBoneco(p); d.close(); recado((p.curto || p.nome) + " não entra mais no escritório. O que cadastrou continua salvo."); }).catch(falhou); } }, "Tirar da equipe"))));
}

// ---------- settings (only the owner) ----------
const guardar = (dados, m) => setDoc(doc(fs, "escritorio", "ajustes"), dados, { merge: true }).then(() => recado(m || "Salvo."), falhou);
function pgAjustes() {
  const end = el("input", { type: "url", value: esc.robo || "", placeholder: "https://avisos.seu-nome.workers.dev", spellcheck: false }), er = erroBox(), st = el("div.estado-robo", { role: "status" }), salvar = el("button.prim", { type: "submit" }, "Salvar e testar");
  const linha = (ok, t) => el("p" + (ok ? ".ok" : ".mal"), el("i", { ariaHidden: "true" }, ok ? "✓" : "!"), t);
  async function testar(u) {
    st.replaceChildren(el("p.dica", "Testando…")); let r = null; try { r = await (await fetch(u, { cache: "no-store" })).json(); } catch (e) {}
    if (!r || !r.ok || !("firebase" in r)) { st.replaceChildren(linha(false, "Não encontrei o robô neste endereço. Confira se copiou inteiro.")); return false; }
    st.replaceChildren(r.telegram ? linha(true, "Telegram ligado: @" + r.robo) : linha(false, "Falta o segredo TELEGRAM na Cloudflare, ou o código está errado."), r.firebase ? linha(true, "Dados do escritório ligados") : linha(false, "Falta o segredo FIREBASE na Cloudflare, ou o arquivo não foi colado inteiro.")); return r.telegram && r.firebase;
  }
  if (esc.robo) testar(esc.robo);
  return [cabeca("Ajustes", "O que vale para o escritório inteiro."),
    el("form.bloco", { noValidate: true, onsubmit: async (e) => { e.preventDefault(); let u; try { u = new URL(end.value.trim()); } catch (x) {} if (!u || !/^https?:$/.test(u.protocol) || (u.protocol === "http:" && u.hostname !== "localhost")) return mostrarErro(er, "Cole o endereço completo. Ele começa com https://", end); mostrarErro(er, ""); salvar.disabled = true; end.value = u.origin; await guardar({ robo: u.origin }); await testar(u.origin); salvar.disabled = false; } },
      el("h2", "Robô do Telegram"), el("p.dica", "É ele que manda os avisos, mesmo com o site fechado. Você liga uma vez e não mexe mais."), campo("Endereço do robô", end, "É o endereço que a Cloudflare mostra depois de criar o robô."), er, st, el("div.acoes", salvar))];
}
const pgNada = () => [cabeca("Nenhuma ferramenta liberada", "Peça para quem administra o escritório liberar o que você precisa usar.")];
setInterval(() => { if (eu && esc && hoje() !== dia) { dia = hoje(); pronto(); } }, 60000); let dia = hoje();

// ---------- the client watches the hearing with a code (asked by virtual/transmissao.js) ----------
// The page the client opens (a copy of assistir.html) lives at an address with the office's name, on Cloudflare Pages.
const LINK_DO_CLIENTE = "https://rafaelgrubertadvocacia.pages.dev";
window.escritorioRecado = recado;
const foneOk = (t) => { const n = (t || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, ""); return n.length === 10 || n.length === 11; };
const foneBr = (t) => { const n = (t || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, ""); return n.length < 10 ? t : "(" + n.slice(0, 2) + ") " + n.slice(2, -4) + "-" + n.slice(-4); };
const zap = (t, texto) => "https://wa.me/55" + (t || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "") + (texto ? "?text=" + encodeURIComponent(texto) : "");
window.escritorioCodigo = ({ lista, criar }) => { // one code per person: the office says who it is, and that name goes over the picture
  const miolo = el("div.miolo"), d = dialogo(miolo);
  const pronto1 = ({ n, nome, telefone }) => {
    const link = LINK_DO_CLIENTE + "/?c=" + n, t = "Olá, " + nome.split(" ")[0] + "! Para assistir à audiência, abra " + link + "\nCódigo: " + n + "\n\nEste acesso é só seu. É proibido gravar e compartilhar.";
    miolo.replaceChildren(el("h2", "Código de " + nome), el("p", "Mande só para " + telefone + ". " + "O nome e o telefone aparecem sobre a imagem da audiência."), el("div.codigo", { ariaLabel: "Código " + n.split("").join(" ") }, n.slice(0, 3) + " " + n.slice(3)), el("p.dica", "O código para de funcionar quando a transmissão acaba."),
      el("div.acoes", el("a.bt.prim", { href: zap(telefone, t), target: "_blank", rel: "noopener" }, "Mandar no WhatsApp"), el("button", { onclick: () => copiar(t, "Link e código copiados.") }, "Copiar link e código"), el("button", { onclick: novo }, "Colocar outra pessoa"), el("button", { onclick: () => d.close() }, "Fechar")));
  };
  function novo() {
    const nome = el("input", { maxLength: 60, autocomplete: "off", placeholder: "Nome e sobrenome" }), fone = el("input", { type: "tel", inputMode: "tel", autocomplete: "off", placeholder: "(27) 99999-9999" }), er = erroBox(), ir = el("button.prim", { type: "submit" }, "Criar código"), ja = lista();
    miolo.replaceChildren(el("form.pilha", { noValidate: true, onsubmit: async (e) => {
      e.preventDefault(); const quem = nome.value.trim().replace(/\s+/g, " "); if (!/\S{2,} .*\S{2,}/.test(quem)) return mostrarErro(er, "Escreva o nome e o sobrenome.", nome); if (!foneOk(fone.value)) return mostrarErro(er, "Escreva o WhatsApp com DDD. Exemplo: (27) 99999-9999", fone);
      ir.disabled = true; try { const n = await criar(quem, foneBr(fone.value)); if (!n) { d.close(); recado("A transmissão acabou."); return; } pronto1(lista().find((p) => p.n === n)); } catch (x) { console.error(x); ir.disabled = false; mostrarErro(er, "Não consegui criar o código. Tente de novo."); }
    } }, el("h2", "Quem vai assistir?"), el("p", "Cada pessoa recebe um código só dela. O nome e o telefone aparecem sobre a imagem da audiência, e ela não consegue mudar."), campo("Nome completo", nome), campo("WhatsApp", fone, "O link vai para este número."), er, el("div.acoes", ir, el("button", { onclick: () => d.close() }, "Fechar"))),
      ja.length ? el("div.pilha", el("h2", "Códigos já criados"), ja.map((p) => el("div.acoes.ja-criado", el("span", p.nome), el("button", { onclick: () => pronto1(p) }, "Ver código")))) : "");
    nome.focus();
  }
  novo();
};
