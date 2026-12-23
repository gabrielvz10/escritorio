// Login, live sync of who is in the office, and the floating panels.
// Used by the first-person view (index.html) and by the big screen (telao.js).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, collection, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { salaDe, CHEGADA, CAMAS } from "./mapa.js";
import { visualDe, daEquipe, rostoDesenhado, avatar } from "./boneco.js";

const fbApp = initializeApp({
  apiKey: "AIzaSyD5IJUcFz9DqfY6tz_EyNwERFZPsm-uDSc",
  authDomain: "escritorio-f20fa.firebaseapp.com",
  projectId: "escritorio-f20fa",
  storageBucket: "escritorio-f20fa.firebasestorage.app",
  messagingSenderId: "521776994949",
  appId: "1:521776994949:web:a68abec804bb99eab5e7ec"
});
export const auth = getAuth(fbApp);
export const fs = initializeFirestore(fbApp, {});
const COL = "escritorio-virtual";
const COL_FOTOS = "escritorio-virtual-fotos"; // { foto: JPEG data URL } per person, kept apart so moving around stays light
const ONLINE_MS = 3 * 60 * 1000;

export const $ = (id) => document.getElementById(id);
export function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
let toastT; export function toast(m, ms = 2800) { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms); }
export const online = (d) => !!(d && d.ativo && Date.now() - d.ativo < ONLINE_MS);

// Everyone's saved record: { nome, pele, cabelo, roupa, x, y, pc, cadeira, cama, ativo } (cadeira = armchair in the big-screen room, cama = bed)
export const estado = { usuario: null, eu: null, outros: new Map(), fotos: new Map(), aoVivo: false };

// ---------- who sleeps where ----------
// Whoever is not in the virtual office sleeps in a bed. Nothing is saved for that: every screen works it out from the
// same list, so it also holds when the browser or the computer just shuts down. Returns bed number -> { uid, nome }.
export function quemDorme(acordado) { // acordado = someone who is out of the office but not asleep (broadcasting from another menu)
  const meu = estado.usuario && estado.usuario.uid, r = new Map(), todos = new Map(estado.outros);
  if (meu) todos.set(meu, estado.eu || {}); const ids = [...todos.keys()].sort(), aqui = (uid) => (uid === meu && estado.eu) || online(todos.get(uid));
  ids.forEach((uid) => { const d = todos.get(uid); if (aqui(uid) && d.cama && !r.has(d.cama)) r.set(d.cama, { uid, nome: d.nome }); });
  ids.forEach((uid, i) => { if (aqui(uid) || uid === acordado) return; for (let k = 0; k < CAMAS.length; k++) { const n = (i + k) % CAMAS.length + 1; if (!r.has(n)) { r.set(n, { uid, nome: todos.get(uid).nome }); break; } } });
  return r;
}

// ---------- faces ----------
// rostoDe(uid, visual): the head for someone: their cut-out photo (a canvas marked .recorte), or a drawn face until they send one.
// estado.fotos: uid -> { foto (PNG data URL of the cut-out head), pele (skin colour taken from the photo) }
const rostos = new Map(), imagens = new Map();
let aoVisual = null; // views rebuild a person when their look or photo changes
// A photo is saved under the person's uid (camera button) or under "equipe-gabriel" etc. (the team's file, which works
// even for who has never come in). When there are both, the newer one counts.
const pessoaDe = (uid) => { const d = estado.usuario && uid === estado.usuario.uid ? estado.eu : estado.outros.get(uid); return d ? daEquipe(d.nome) : null; };
function fotoDe(uid) { const a = estado.fotos.get(uid), k = pessoaDe(uid), b = k && estado.fotos.get("equipe-" + k); return a && b ? (b.em > a.em ? b : a) : a || b; }
function mudouFoto(id) { // redraw whoever uses that photo
  renderLista(); if (!aoVisual) return; if (!id.startsWith("equipe-")) return aoVisual(id);
  [estado.usuario && estado.usuario.uid, ...estado.outros.keys()].forEach((uid) => { if (uid && "equipe-" + pessoaDe(uid) === id) aoVisual(uid); });
}
export function rostoDe(uid, v) {
  const f = fotoDe(uid), img = f && imagens.get(f.foto);
  const chave = img ? "f" + f.foto.length + f.foto.slice(-40) : "d" + v.pele + v.cabelo;
  const r = rostos.get(uid);
  if (r && r.chave === chave) return r.c;
  let c;
  if (img) { c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); c.recorte = true; c.pele = f.pele || v.pele; }
  else c = rostoDesenhado(v.pele, v.cabelo);
  rostos.set(uid, { chave, c }); return c;
}
function carregarFoto(uid, dados) {
  if (!dados || !dados.foto) { if (estado.fotos.delete(uid)) mudouFoto(uid); return; }
  const atual = estado.fotos.get(uid); if (atual && atual.foto === dados.foto && atual.em === dados.em) return;
  const img = new Image(); img.onload = () => { imagens.set(dados.foto, img); estado.fotos.set(uid, { foto: dados.foto, pele: dados.pele, em: dados.em || 0 }); mudouFoto(uid); };
  img.src = dados.foto;
}

// ---------- panels ----------
export function montarInterface(dica) {
  const html = `
<div class="painel quem" id="quem"><h1 id="quem-titulo">No escritório agora <span class="n" id="quem-n"></span></h1><ul id="quem-lista"></ul></div>
<div class="painel dica" id="dica"></div>
<div class="pc" id="pc" hidden>
  <div class="tela" role="dialog" aria-labelledby="pc-titulo">
    <div class="barra"><b id="pc-titulo">Computador 1</b><span id="pc-info" role="status"></span><button type="button" id="btn-levantar">Levantar do computador</button></div>
    <div class="monitor"><div class="navegador" id="pc-navegador"></div><div class="msg" id="pc-msg" role="status">
      <p class="grande" id="pc-msg-titulo"></p><p id="pc-msg-texto"></p><button type="button" id="pc-ligar" hidden>Tentar de novo</button>
    </div></div>
  </div>
</div>
<div class="recorte" id="recorte" hidden>
  <div class="caixa" role="dialog" aria-labelledby="rec-titulo">
    <h2 id="rec-titulo">Foto do rosto</h2>
    <p id="rec-msg">Recortando a cabeça da foto…</p>
    <canvas id="rec-tela" width="480" height="600"></canvas>
    <div class="acoes"><button type="button" id="rec-outra">Escolher outra foto</button><button type="button" id="rec-cancelar">Cancelar</button><button type="button" class="primary" id="rec-usar" disabled>Usar esta foto</button></div>
  </div>
</div>
<input type="file" id="rec-arquivo" accept="image/*,.txt" hidden>
<div class="aviso" id="aviso" hidden></div>
<div class="toast" id="toast" role="status" hidden></div>`;
  document.body.insertAdjacentHTML("beforeend", html);
  $("dica").textContent = dica;
  $("quem-titulo").addEventListener("click", () => $("quem").classList.toggle("aberto"));
  $("rec-arquivo").addEventListener("change", (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) (/\.txt$/i.test(f.name) ? fotosDaEquipe(f) : abrirRecorte(f)); });
  $("rec-cancelar").addEventListener("click", () => { rec.vez++; $("recorte").hidden = true; });
  $("rec-usar").addEventListener("click", usarRecorte);
  $("rec-outra").addEventListener("click", () => $("rec-arquivo").click());
}
let dicaFora = false;
export function esconderDica() { if (dicaFora) return; dicaFora = true; $("dica").style.opacity = "0"; setTimeout(() => ($("dica").hidden = true), 450); }

export function miniatura(uid, v) { return avatar(rostoDe(uid, v), v, 26); }
const ICONE_FOTO = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/></svg>';
export function renderLista() {
  const { usuario, eu, outros } = estado; if (!usuario || !eu) return;
  const ul = $("quem-lista"); ul.replaceChildren();
  const aqui = [[usuario.uid, eu], ...[...outros.entries()].filter(([, d]) => online(d)).sort((a, b) => (a[1].nome || "").localeCompare(b[1].nome || ""))];
  $("quem-n").textContent = aqui.length;
  aqui.forEach(([uid, d]) => {
    const li = el("li"); li.appendChild(miniatura(uid, d));
    const t = el("div"); t.appendChild(el("b", null, (d.nome || "Alguém") + (uid === usuario.uid ? " (você)" : "")));
    t.appendChild(document.createTextNode(" ")); t.appendChild(el("span", null, d.pc ? "no Computador " + d.pc : d.cama ? "dormindo" : d.cadeira && estado.aoVivo ? "assistindo à audiência" : salaDe(d.x, d.y)));
    li.appendChild(t);
    const bf = el("button", "btn-foto"); bf.type = "button"; bf.innerHTML = ICONE_FOTO;
    const quem = uid === usuario.uid ? "você" : (d.nome || "Alguém");
    bf.title = bf.ariaLabel = uid === usuario.uid ? "Trocar a sua foto" : "Trocar a foto de " + quem;
    bf.addEventListener("click", (e) => { e.stopPropagation(); escolherFoto(uid, quem); });
    li.appendChild(bf); ul.appendChild(li);
  });
}
export function pcOcupado(n) { for (const [, d] of estado.outros) if (online(d) && d.pc === n) return d.nome || "Alguém"; return null; }

let aoLevantar = null;
export function abrirPc(n, levantar) { aoLevantar = levantar; $("pc-titulo").textContent = "Computador " + n; $("pc").hidden = false; }
export function fecharPcPainel() { $("pc").hidden = true; }
document.addEventListener("click", (e) => { if (e.target && e.target.id === "btn-levantar" && aoLevantar) aoLevantar(); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if ($("recorte") && !$("recorte").hidden) { $("recorte").hidden = true; return; }
  if ($("pc") && !$("pc").hidden && aoLevantar) aoLevantar();
});

// ---------- face photo: pick, frame, save ----------
// The photo is cut automatically: only the head (hair, face, beard, glasses) is kept, without background or neck.
const rec = { uid: null, resultado: null, vez: 0 };
function escolherFoto(uid, quem) { if (!uid) return; rec.uid = uid; $("rec-titulo").textContent = quem === "você" ? "Sua foto do rosto" : "Foto do rosto de " + quem; $("rec-arquivo").click(); }
function mostrarRecorte(msg, cabeca) {
  const tela = $("rec-tela"), g = tela.getContext("2d"); g.clearRect(0, 0, tela.width, tela.height);
  $("rec-msg").textContent = msg; $("rec-usar").disabled = !cabeca;
  if (cabeca) { const e = Math.min(tela.width * 0.8 / cabeca.width, tela.height * 0.8 / cabeca.height), w = cabeca.width * e, h = cabeca.height * e; g.drawImage(cabeca, (tela.width - w) / 2, (tela.height - h) / 2, w, h); }
}
// The team's file: everybody's photo, already cut out, in one go. { gabriel: { foto, pele }, ... }
async function fotosDaEquipe(arquivo) {
  let lista; try { lista = Object.entries(JSON.parse(await arquivo.text())).filter(([k, d]) => daEquipe(k) === k && d && /^data:image\//.test(d.foto) && /^#[0-9a-f]{6}$/i.test(d.pele)); } catch (e) { lista = []; }
  if (!lista.length) { toast("Esse arquivo não é o das fotos da equipe."); return; }
  toast("Colocando as fotos…");
  try { for (const [k, d] of lista) { const dados = { foto: d.foto, pele: d.pele, em: Date.now() }; await setDoc(doc(fs, COL_FOTOS, "equipe-" + k), dados); carregarFoto("equipe-" + k, dados); } toast("Pronto: " + lista.length + " fotos colocadas.", 5000); }
  catch (e) { console.error(e); toast(e && e.code === "permission-denied" ? "O Firebase não deixou salvar as fotos. Falta publicar as regras." : "Não consegui salvar as fotos. Verifique a internet e tente de novo.", 8000); }
}
async function abrirRecorte(arquivo) {
  const vez = ++rec.vez; rec.resultado = null;
  $("recorte").hidden = false; mostrarRecorte("Recortando a cabeça da foto… (na primeira vez pode levar alguns segundos)", null);
  try {
    const img = new Image(), url = URL.createObjectURL(arquivo); img.src = url;
    await img.decode().catch(() => { throw new Error("imagem"); });
    const { recortarCabeca, codificar } = await import("./recorte.js");
    const r = await recortarCabeca(img); URL.revokeObjectURL(url);
    if (vez !== rec.vez) return;
    r.foto = codificar(r.canvas); rec.resultado = r; mostrarRecorte("Assim vai ficar a cabeça do bonequinho. Se cortou errado, escolha outra foto, de frente e com o rosto bem visível.", r.canvas);
  } catch (e) {
    console.error(e); if (vez !== rec.vez) return;
    mostrarRecorte(e && e.message === "imagem" ? "Não consegui abrir essa imagem. Tente uma foto JPG ou PNG." : e && e.message === "sem rosto" ? "Não encontrei um rosto nessa foto. Escolha uma foto de frente, com o rosto bem visível." : "Não consegui recortar a foto. Verifique a internet e tente de novo.", null);
  }
}
async function usarRecorte() {
  const r = rec.resultado; if (!r) return;
  const foto = r.foto;
  $("rec-usar").disabled = true;
  try { await setDoc(doc(fs, COL_FOTOS, rec.uid), { foto, pele: r.pele, em: Date.now() }); $("recorte").hidden = true; toast("Foto salva."); carregarFoto(rec.uid, { foto, pele: r.pele, em: Date.now() }); }
  catch (e) { console.error(e); toast("Não consegui salvar a foto. Tente de novo."); }
  finally { $("rec-usar").disabled = false; }
}

// ---------- saving ----------
export async function salvarEu() {
  const { usuario, eu } = estado; if (!usuario || !eu) return;
  eu.ativo = Date.now();
  try { await setDoc(doc(fs, COL, usuario.uid), eu); } catch (e) { console.error(e); }
}
// Closing the page cuts an ordinary save short, so the goodbye goes in a small request the browser finishes by itself.
// If even that is lost (computer switched off), the others notice after ONLINE_MS.
let cracha = null; const renovarCracha = () => { const u = estado.usuario; if (u && u.getIdToken) u.getIdToken().then((t) => { cracha = t; }, () => {}); };
function despedida(uid) {
  if (!cracha) return; const nada = { nullValue: null }, campos = { ativo: { integerValue: "0" }, pc: nada, cadeira: nada, cama: nada };
  let janela = window; try { if (window.top.document) janela = window.top; } catch (e) {} // the outer page stays open when only the menu changes
  janela.fetch("https://firestore.googleapis.com/v1/projects/" + fbApp.options.projectId + "/databases/(default)/documents/" + COL + "/" + uid + "?" + Object.keys(campos).map((c) => "updateMask.fieldPaths=" + c).join("&"), { method: "PATCH", keepalive: true, headers: { Authorization: "Bearer " + cracha, "Content-Type": "application/json" }, body: JSON.stringify({ fields: campos }) }).catch(() => {});
}
function sair() { const { usuario, eu } = estado; if (eu && usuario) { eu.ativo = 0; eu.pc = eu.cadeira = eu.cama = null; despedida(usuario.uid); setDoc(doc(fs, COL, usuario.uid), eu).catch(() => {}); } }
window.addEventListener("pagehide", sair);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && estado.eu) salvarEu(); });

// ---------- start ----------
// aoEntrar(eu, acordou): the first time, walk me in from the door; after that I wake up beside my bed.
// aoOutro(uid, dados, anterior): someone else changed. aoSumir(uid): someone left the list.
export function conectar({ aoEntrar, aoOutro, aoSumir, visual }) {
  aoVisual = visual;
  let parar = null, pararFotos = null, batida = null;
  onAuthStateChanged(auth, (user) => {
    if (parar) { parar(); parar = null; } if (pararFotos) { pararFotos(); pararFotos = null; } if (batida) clearInterval(batida);
    estado.usuario = user; estado.eu = null; estado.outros.clear();
    if (!user) { aviso("Entre no site do escritório para usar o escritório virtual."); return; }
    $("aviso").hidden = true; renovarCracha();
    const primeiroNome = (user.displayName || user.email || "Eu").replace(/^dra?\.?\s+/i, "").split(/[ @]/)[0];
    let jaVeio = false;
    const entrar = () => {
      const minha = jaVeio && [...quemDorme()].find(([, q]) => q.uid === user.uid), onde = minha ? CAMAS[minha[0] - 1].sai : CHEGADA;
      const { nome, ...visual } = visualDe(user.uid, primeiroNome);
      estado.eu = { nome: nome || primeiroNome, ...visual, x: onde.x, y: onde.y, pc: null, cadeira: null, cama: null, ativo: Date.now() };
      aoEntrar(estado.eu, !!minha); salvarEu();
    };
    parar = onSnapshot(collection(fs, COL), (s) => {
      const vistos = new Set();
      s.docs.forEach((d) => {
        const dados = d.data();
        if (d.id === user.uid) { jaVeio = true; return; }
        vistos.add(d.id);
        const anterior = estado.outros.get(d.id); estado.outros.set(d.id, dados);
        aoOutro(d.id, dados, anterior);
      });
      for (const uid of [...estado.outros.keys()]) if (!vistos.has(uid)) { estado.outros.delete(uid); aoSumir(uid); }
      if (!estado.eu) entrar();
      renderLista();
    }, (e) => {
      aviso(e && e.code === "permission-denied" ? "O escritório virtual é só para a equipe do escritório." : "Não consegui entrar no escritório virtual. Verifique a internet.");
    });
    pararFotos = onSnapshot(collection(fs, COL_FOTOS), (s) => {
      const tem = new Set(); s.docs.forEach((d) => { tem.add(d.id); carregarFoto(d.id, d.data()); });
      for (const uid of [...estado.fotos.keys()]) if (!tem.has(uid)) carregarFoto(uid, null);
    }, (e) => { console.error(e); toast("Não consegui carregar as fotos da equipe" + (e && e.code === "permission-denied" ? ": falta publicar as regras no Firebase." : "."), 8000); });
    batida = setInterval(() => { renovarCracha(); salvarEu(); renderLista(); }, 45000);
  });
}
export function aviso(m) { $("aviso").textContent = m; $("aviso").hidden = false; }
