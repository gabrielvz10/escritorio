// Broadcasting a hearing to the big screen. This runs in the outer page (the one with the menu), not inside the
// virtual office, so the broadcast goes on when Dr. Rafael opens another menu item or changes the view.
// The video goes straight from this computer to each person (WebRTC); Firestore only carries the "who connects to whom".
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, query, where, setDoc, updateDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { SERVIDORES, caminhoDaEquipe, direto, juntarRotas } from "./receber.js?v=17";

// Whoever watches may be on a network that blocks the direct way: both sides can use a relay (kept in Cloudflare). The client gets it with the code; the team, with its account.
const CAMINHO = "https://rafaelgrubertadvocacia.pages.dev/caminho?c=", CODIGO = "https://rafaelgrubertadvocacia.pages.dev/codigo?t=";
const pedirCaminho = (n) => Promise.race([fetch(CAMINHO + n).then((r) => (r.ok ? r.json() : null)), new Promise((ok) => setTimeout(ok, 5000))]).then((d) => (d && d.iceServers ? d.iceServers : SERVIDORES)).catch(() => SERVIDORES);
const fs = getFirestore(getApp()), auth = getAuth(getApp());
let t = null; // the broadcast in progress

async function iniciar({ nome, pode, comMicrofone }) {
  if (t) throw new Error("ja-transmitindo");
  const uid = auth.currentUser.uid;
  const tela = await navigator.mediaDevices.getDisplayMedia({
    video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: { ideal: 24, max: 30 } },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    systemAudio: "include", windowAudio: "system", surfaceSwitching: "include", selfBrowserSurface: "exclude",
  });
  let voz = null, vozFalhou = false;
  if (comMicrofone) { try { voz = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { vozFalhou = true; } }
  const video = tela.getVideoTracks()[0], temSom = tela.getAudioTracks().length > 0;
  const som = new AudioContext(), saida = som.createMediaStreamDestination(), ganhoVoz = som.createGain();
  if (temSom) som.createMediaStreamSource(new MediaStream(tela.getAudioTracks())).connect(saida);
  if (voz) som.createMediaStreamSource(voz).connect(ganhoVoz).connect(saida);
  som.resume().catch(() => {});
  const eu = t = { uid, sessao: crypto.randomUUID(), pode: pode || null, tela, voz, som, ganhoVoz, fluxo: new MediaStream([video, ...saida.stream.getAudioTracks()]), pares: new Map(), codigos: new Map(), micLigado: !!voz };
  const ref = doc(fs, "escritorio-telao", "atual"), dados = { uid, nome, sessao: eu.sessao, pode: eu.pode, desde: Date.now() };
  try { await setDoc(ref, { ...dados, ativo: Date.now() }); } catch (e) { desligar(eu); throw e; }
  if (t !== eu) return null;
  video.addEventListener("ended", parar); // "stop sharing" in the browser's own bar
  eu.batida = setInterval(() => setDoc(ref, { ...dados, ativo: Date.now() }).catch(() => {}), 20000);
  eu.ouvir = onSnapshot(query(collection(fs, "escritorio-telao-sinais"), where("dono", "==", uid)), (s) => {
    if (t !== eu) return;
    const vistos = new Set();
    s.docs.forEach((d) => {
      const p = d.data(); vistos.add(d.id);
      if (p.sessao !== eu.sessao) { deleteDoc(doc(fs, "escritorio-telao-sinais", d.id)).catch(() => {}); return; }
      if (!eu.pares.has(d.id) && !p.resposta && !p.negado) atender(eu, d.id, p);
    });
    for (const [id, pc] of eu.pares) if (!vistos.has(id)) { if (pc) pc.close(); eu.pares.delete(id); mostrar(); }
  }, () => {});
  caminhoDaEquipe(auth); montarBarra(); mostrar();
  return { temSom, vozFalhou };
}

// The answer goes straight to the database: the library's own queue can take too long while this tab is hidden behind the hearing.
const DIRETO = "https://firestore.googleapis.com/v1/projects/escritorio-f20fa/databases/(default)/documents/escritorio-telao-sinais/";
async function responder(ref, resposta) {
  try { const r = await fetch(DIRETO + encodeURIComponent(ref.id) + "?updateMask.fieldPaths=resposta&currentDocument.exists=true", { method: "PATCH", headers: { Authorization: "Bearer " + await auth.currentUser.getIdToken(), "Content-Type": "application/json" }, body: JSON.stringify({ fields: { resposta: { stringValue: resposta } } }) }); if (r.ok) return; } catch (e) {}
  await updateDoc(ref, { resposta });
}

async function atender(eu, id, pedido) {
  const ref = doc(fs, "escritorio-telao-sinais", id);
  const cliente = pedido.de === "cliente"; // came with a code instead of an account
  if (cliente ? !eu.codigos.has(pedido.codigo) : eu.pode && !eu.pode.includes(pedido.de)) { eu.pares.set(id, null); updateDoc(ref, { negado: true }).catch(() => {}); return; }
  eu.pares.set(id, null); const servidores = await (cliente ? pedirCaminho(pedido.codigo) : caminhoDaEquipe(auth)); if (t !== eu || !eu.pares.has(id)) return; // null holds the place while it waits
  const pc = new RTCPeerConnection({ iceServers: servidores }); pc.cliente = cliente; pc.nome = cliente ? eu.codigos.get(pedido.codigo).nome : ""; eu.pares.set(id, pc);
  if (!cliente) pc.addEventListener("datachannel", (e) => atenderPedidos(eu, e.channel)); // never the client
  pc.addEventListener("connectionstatechange", () => { if (pc.connectionState === "failed") pc.close(); mostrar(); });
  try {
    await pc.setRemoteDescription({ type: "offer", sdp: pedido.oferta });
    eu.fluxo.getTracks().forEach((f) => pc.addTrack(f, eu.fluxo));
    await pc.setLocalDescription(await pc.createAnswer());
    for (const s of pc.getSenders()) if (s.track && s.track.kind === "video") { const p = s.getParameters(); if (p.encodings && p.encodings[0]) { p.encodings[0].maxBitrate = 2500000; p.degradationPreference = "maintain-resolution"; s.setParameters(p).catch(() => {}); } }
    await juntarRotas(pc, servidores !== SERVIDORES);
    if (eu.pares.get(id) === pc) await responder(ref, pc.localDescription.sdp);
  } catch (e) { console.error(e); pc.close(); }
}

function desligar(eu) { // releases the screen and the microphone at once
  if (t === eu) t = null;
  if (eu.gravacao) eu.gravacao.parar(); // downloads what was recorded
  clearInterval(eu.batida); if (eu.ouvir) eu.ouvir();
  [eu.tela, eu.voz].forEach((f) => f && f.getTracks().forEach((x) => x.stop()));
  eu.pares.forEach((pc) => pc && pc.close()); eu.som.close().catch(() => {});
  if (barra) { vaga.disconnect(); barra.remove(); barra = null; document.documentElement.style.removeProperty("--vaga-transmissao"); }
}
function parar() {
  const eu = t; if (!eu) return; const ids = [...eu.pares.keys()]; desligar(eu); [...eu.codigos.keys()].forEach(apagarCodigo);
  setDoc(doc(fs, "escritorio-telao", "atual"), { uid: eu.uid, nome: "", sessao: "", pode: null, desde: 0, ativo: 0 }).catch(() => {});
  ids.forEach((id) => deleteDoc(doc(fs, "escritorio-telao-sinais", id)).catch(() => {}));
}
addEventListener("pagehide", parar);
onAuthStateChanged(auth, (u) => { if (t && (!u || u.uid !== t.uid)) parar(); });

// ---------- recording ----------
// Records a stream on this computer and downloads the file when it stops. Nothing is sent anywhere.
// It lives in the outer page so that whoever is watching still gets the file when the menu changes.
// "avc3" and not "avc1": with avc1 the picture breaks when its size changes halfway (another window, unstable internet).
const FORMATOS = ["avc3.640028", "avc3.4D0028", "avc3.42E028", "avc3.42E01F"].flatMap((v) => [v + ",mp4a.40.2", v + ",opus"]).map((c) => "video/mp4;codecs=" + c).concat("video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/mp4");
const formato = () => (window.MediaRecorder ? FORMATOS.find((f) => MediaRecorder.isTypeSupported(f)) : null);
const gravacoes = new Set();
const segurar = (e) => { e.preventDefault(); e.returnValue = ""; }; // closing the site while recording would lose the video: the browser asks first
function gravar(fluxo, aoTerminar) { // aoTerminar(true) = the file was downloaded
  const rec = new MediaRecorder(new MediaStream(fluxo.getTracks()), { mimeType: formato(), videoBitsPerSecond: 1500000, audioBitsPerSecond: 96000 }), partes = [];
  const g = { desde: Date.now(), parar: () => { if (rec.state !== "inactive") rec.stop(); } };
  rec.addEventListener("dataavailable", (e) => { if (e.data.size) partes.push(e.data); });
  rec.addEventListener("stop", async () => {
    gravacoes.delete(g); if (!gravacoes.size) removeEventListener("beforeunload", segurar);
    let ok = false; try { ok = await baixar(partes, rec.mimeType, g.desde); } catch (e) { console.error(e); } if (aoTerminar) try { aoTerminar(ok); } catch (e) {} // the page that asked may be gone
  });
  rec.start(1000); if (!gravacoes.size) addEventListener("beforeunload", segurar); gravacoes.add(g); return g;
}
async function baixar(partes, tipo, desde) {
  if (!partes.length) return false;
  const mp4 = tipo.includes("mp4"), d = new Date(desde), z = (n) => String(n).padStart(2, "0");
  if (mp4) { // the header calls the video "avc3", which few players know; "avc1" is the same picture under the name they all know
    const inicio = new Uint8Array(await new Blob(partes.slice(0, 3)).arrayBuffer()), eh = (k, nome) => [...nome].every((l, n) => inicio[k + n] === l.charCodeAt(0));
    for (let k = 0; k < inicio.length - 4 && !eh(k, "mdat"); k++) if (eh(k, "avc3")) inicio[k + 3] = 49; // "1"
    partes = [inicio, ...partes.slice(3)];
  }
  const url = URL.createObjectURL(new Blob(partes, { type: mp4 ? "video/mp4" : "video/webm" })), a = document.createElement("a");
  a.href = url; a.download = `audiencia-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}h${z(d.getMinutes())}.${mp4 ? "mp4" : "webm"}`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 600000); return true;
}
const tempo = (g) => { const s = Math.floor((Date.now() - g.desde) / 1000), z = (n) => String(n).padStart(2, "0"); return (s >= 3600 ? Math.floor(s / 3600) + ":" : "") + z(Math.floor(s / 60) % 60) + ":" + z(s % 60); };
function alternarGravacao() { // the broadcaster's own recording
  const eu = t; if (!eu) return;
  if (eu.gravacao) { eu.gravacao.parar(); return; }
  try { eu.gravacao = gravar(eu.fluxo, () => { clearInterval(eu.relogio); eu.gravacao = null; mostrar(); }); eu.relogio = setInterval(mostrar, 1000); } catch (e) { console.error(e); }
  mostrar();
}

// ---------- the small bar that stays on screen while broadcasting ----------
let barra = null;
// The bar has a strip of its own at the bottom: the page above it shrinks, so it never covers a button there.
const vaga = new ResizeObserver(() => { if (barra) document.documentElement.style.setProperty("--vaga-transmissao", Math.ceil(barra.getBoundingClientRect().height) + 16 + "px"); });
const assistindo = () => t ? [...t.pares.values()].filter((pc) => pc && pc.connectionState === "connected").length : 0;
const clientes = () => t ? [...t.pares.values()].filter((pc) => pc && pc.cliente && pc.connectionState === "connected").length : 0;
function montarBarra() {
  barra = document.createElement("div"); barra.id = "barra-transmissao"; barra.setAttribute("role", "region"); barra.setAttribute("aria-label", "Transmissão da audiência");
  barra.innerHTML = `<style>
#barra-transmissao { position: fixed; right: 12px; bottom: 8px; z-index: 90; display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border-radius: 12px; background: #1c1c1c; border: 1px solid #3a3a3a; color: #ededed; font: 500 14px/1.3 "IBM Plex Sans", system-ui, sans-serif; box-shadow: 0 14px 30px -14px rgba(0,0,0,.7); }
@media (max-width: 900px) { #barra-transmissao { left: 12px; flex-wrap: wrap; } }
#barra-transmissao i { width: 10px; height: 10px; border-radius: 50%; background: #ff4d4d; flex: none; }
#barra-transmissao button { font: inherit; padding: 8px 12px; border-radius: 9px; border: 1px solid #404040; background: #2a2a2a; color: #ededed; cursor: pointer; }
#barra-transmissao button.parar { background: #b3261e; border-color: #b3261e; font-weight: 600; }
#barra-transmissao :focus-visible { outline: 2px solid #3fae7e; outline-offset: 2px; }
.app { height: calc(100% - var(--vaga-transmissao, 0px)); }
#quadro { box-sizing: border-box; max-height: calc(100vh - var(--vaga-transmissao, 0px)); max-height: calc(100dvh - var(--vaga-transmissao, 0px)); }
</style><i></i><span class="txt" role="status"></span><button type="button" class="mic"></button><button type="button" class="gravar"></button><button type="button" class="cliente">Mostrar para o cliente</button><button type="button" class="parar">Parar transmissão</button>`;
  barra.querySelector(".parar").addEventListener("click", parar);
  barra.querySelector(".mic").addEventListener("click", () => { if (!t || !t.voz) return; t.micLigado = !t.micLigado; t.ganhoVoz.gain.value = t.micLigado ? 1 : 0; mostrar(); });
  barra.querySelector(".gravar").addEventListener("click", alternarGravacao);
  barra.querySelector(".cliente").addEventListener("click", abrirCodigo);
  document.body.appendChild(barra); vaga.observe(barra);
}
function mostrar() {
  if (!barra || !t) return; const n = assistindo();
  barra.querySelector(".txt").textContent = "Transmitindo no telão · " + (n === 0 ? "ninguém assistindo" : n === 1 ? "1 pessoa assistindo" : n + " pessoas assistindo") + (clientes() ? " (" + (clientes() === 1 ? "cliente: " + ([...t.pares.values()].find((pc) => pc && pc.cliente && pc.connectionState === "connected").nome || "1") : clientes() + " clientes") + ")" : "");
  const m = barra.querySelector(".mic"); m.hidden = !t.voz; m.style.display = t.voz ? "" : "none"; m.textContent = t.micLigado ? "Desligar meu microfone" : "Ligar meu microfone";
  const g = barra.querySelector(".gravar"); g.style.display = formato() ? "" : "none"; g.textContent = t.gravacao ? "Parar gravação " + tempo(t.gravacao) : "Gravar";
}

// ---------- the client watches on the phone ----------
// One six-digit code for each person, with the name and the phone the office wrote (they go over the picture, and the
// client can't change them). The codes only work for this broadcast and die with it. The page the client opens is assistir.html.
const GUARDADO = "escritorio-codigo", guardados = () => (localStorage.getItem(GUARDADO) || "").split(",").filter(Boolean), guardar = (l) => (l.length ? localStorage.setItem(GUARDADO, l.join(",")) : localStorage.removeItem(GUARDADO));
const apagarCodigo = (n) => deleteDoc(doc(fs, "codigos", n)).then(() => guardar(guardados().filter((x) => x !== n))).catch(() => {});
async function criarCodigo(nome, telefone) { // the record has a long secret name; the server gives the six digits that stand for it
  const eu = t; if (!eu) return null;
  if (!eu.codigos.size) await Promise.all(guardados().map(apagarCodigo)); // the computer was turned off in the middle of the last one
  const id = crypto.randomUUID().replace(/-/g, ""), txt = (v) => ({ stringValue: v }); let n; // straight to the database: with this tab hidden behind the hearing, the library's own queue can take too long
  const w = await direto(auth, "codigos?documentId=" + id, { method: "POST", body: JSON.stringify({ fields: { dono: txt(eu.uid), sessao: txt(eu.sessao), em: { integerValue: String(Date.now()) }, cliente: txt(nome), telefone: txt(telefone) } }) }); if (!w.ok) throw new Error("codigo " + w.status);
  guardar([...guardados(), id]);
  try { const r = await fetch(CODIGO + id, { method: "POST" }); if (!r.ok) throw new Error("codigo " + r.status); n = (await r.json()).c; } catch (e) { apagarCodigo(id); throw e; }
  if (t !== eu) { apagarCodigo(id); return null; } eu.codigos.set(id, { n, nome, telefone }); return n;
}
function atenderPedidos(eu, canal) { // someone of the team who is watching wants a code for the client
  canal.addEventListener("message", async (e) => {
    let d, r; try { d = JSON.parse(e.data); } catch (x) { return; } const ok = (v, max) => typeof v === "string" && v.trim() && v.length <= max;
    try { if (t !== eu) r = {}; else if (d.lista) r = { lista: [...eu.codigos.values()] }; else if (ok(d.nome, 60) && ok(d.telefone, 20)) r = { n: await criarCodigo(d.nome, d.telefone) }; else r = { erro: "pedido" }; } catch (x) { console.error(x); r = { erro: "codigo" }; }
    if (canal.readyState === "open") canal.send(JSON.stringify({ ...r, k: d.k }));
  });
}
const abrirCodigo = () => { if (t) window.escritorioCodigo({ lista: () => (t ? [...t.codigos.values()] : []), criar: criarCodigo }); };

window.escritorioTransmissao = { iniciar, parar, abrirCodigo, ativa: () => !!t, imagem: () => (t ? t.tela.getVideoTracks()[0] : null),
  podeGravar: () => !!formato(), gravar, tempo, alternarGravacao, minhaGravacao: () => t && t.gravacao };
