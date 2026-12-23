// Broadcasting a hearing to the big screen. This runs in the outer page (the one with the menu), not inside the
// virtual office, so the broadcast goes on when Dr. Rafael opens another menu item or changes the view.
// The video goes straight from this computer to each person (WebRTC); Firestore only carries the "who connects to whom".
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, query, where, setDoc, updateDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const SERVIDORES = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
const fs = getFirestore(getApp()), auth = getAuth(getApp());
let t = null; // the broadcast in progress

const juntarRotas = (pc) => new Promise((ok) => { // waits until this computer knows its own addresses
  if (pc.iceGatheringState === "complete") return ok();
  const fim = () => { clearTimeout(limite); pc.removeEventListener("icegatheringstatechange", ver); ok(); };
  const ver = () => { if (pc.iceGatheringState === "complete") fim(); }, limite = setTimeout(fim, 2500);
  pc.addEventListener("icegatheringstatechange", ver);
});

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
  const eu = t = { uid, sessao: crypto.randomUUID(), pode: pode || null, tela, voz, som, ganhoVoz, fluxo: new MediaStream([video, ...saida.stream.getAudioTracks()]), pares: new Map(), micLigado: !!voz };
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
  montarBarra(); mostrar();
  return { temSom, vozFalhou };
}

async function atender(eu, id, pedido) {
  const ref = doc(fs, "escritorio-telao-sinais", id);
  if (eu.pode && !eu.pode.includes(pedido.de)) { eu.pares.set(id, null); updateDoc(ref, { negado: true }).catch(() => {}); return; }
  const pc = new RTCPeerConnection({ iceServers: SERVIDORES }); eu.pares.set(id, pc);
  pc.addEventListener("connectionstatechange", () => { if (pc.connectionState === "failed") pc.close(); mostrar(); });
  try {
    await pc.setRemoteDescription({ type: "offer", sdp: pedido.oferta });
    eu.fluxo.getTracks().forEach((f) => pc.addTrack(f, eu.fluxo));
    await pc.setLocalDescription(await pc.createAnswer());
    for (const s of pc.getSenders()) if (s.track && s.track.kind === "video") { const p = s.getParameters(); if (p.encodings && p.encodings[0]) { p.encodings[0].maxBitrate = 2500000; s.setParameters(p).catch(() => {}); } }
    await juntarRotas(pc);
    if (eu.pares.get(id) === pc) await updateDoc(ref, { resposta: pc.localDescription.sdp });
  } catch (e) { console.error(e); pc.close(); }
}

function desligar(eu) { // releases the screen and the microphone at once
  if (t === eu) t = null;
  clearInterval(eu.batida); if (eu.ouvir) eu.ouvir();
  [eu.tela, eu.voz].forEach((f) => f && f.getTracks().forEach((x) => x.stop()));
  eu.pares.forEach((pc) => pc && pc.close()); eu.som.close().catch(() => {});
  if (barra) { barra.remove(); barra = null; }
}
function parar() {
  const eu = t; if (!eu) return; const ids = [...eu.pares.keys()]; desligar(eu);
  setDoc(doc(fs, "escritorio-telao", "atual"), { uid: eu.uid, nome: "", sessao: "", pode: null, desde: 0, ativo: 0 }).catch(() => {});
  ids.forEach((id) => deleteDoc(doc(fs, "escritorio-telao-sinais", id)).catch(() => {}));
}
addEventListener("pagehide", parar);
onAuthStateChanged(auth, (u) => { if (t && (!u || u.uid !== t.uid)) parar(); });

// ---------- the small bar that stays on screen while broadcasting ----------
let barra = null;
const assistindo = () => t ? [...t.pares.values()].filter((pc) => pc && pc.connectionState === "connected").length : 0;
function montarBarra() {
  barra = document.createElement("div"); barra.id = "barra-transmissao"; barra.setAttribute("role", "region"); barra.setAttribute("aria-label", "Transmissão da audiência");
  barra.innerHTML = `<style>
#barra-transmissao { position: fixed; right: 16px; bottom: 16px; z-index: 90; display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border-radius: 12px; background: #1b2030; border: 1px solid #3a4360; color: #eef1f8; font: 500 14px/1.3 "IBM Plex Sans", system-ui, sans-serif; box-shadow: 0 14px 30px -14px rgba(0,0,0,.7); }
#barra-transmissao i { width: 10px; height: 10px; border-radius: 50%; background: #ff4d4d; flex: none; }
#barra-transmissao button { font: inherit; padding: 8px 12px; border-radius: 9px; border: 1px solid #465070; background: #2a3146; color: #eef1f8; cursor: pointer; }
#barra-transmissao button.parar { background: #b3261e; border-color: #b3261e; font-weight: 600; }
#barra-transmissao :focus-visible { outline: 2px solid #e3c35a; outline-offset: 2px; }
</style><i></i><span class="txt" role="status"></span><button type="button" class="mic"></button><button type="button" class="parar">Parar transmissão</button>`;
  barra.querySelector(".parar").addEventListener("click", parar);
  barra.querySelector(".mic").addEventListener("click", () => { if (!t || !t.voz) return; t.micLigado = !t.micLigado; t.ganhoVoz.gain.value = t.micLigado ? 1 : 0; mostrar(); });
  document.body.appendChild(barra);
}
function mostrar() {
  if (!barra || !t) return; const n = assistindo();
  barra.querySelector(".txt").textContent = "Transmitindo no telão · " + (n === 0 ? "ninguém assistindo" : n === 1 ? "1 pessoa assistindo" : n + " pessoas assistindo");
  const m = barra.querySelector(".mic"); m.hidden = !t.voz; m.style.display = t.voz ? "" : "none"; m.textContent = t.micLigado ? "Desligar meu microfone" : "Ligar meu microfone";
}

window.escritorioTransmissao = { iniciar, parar, ativa: () => !!t, imagem: () => (t ? t.tela.getVideoTracks()[0] : null) };
