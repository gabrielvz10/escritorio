// Receiving the broadcast: used by the big screen (telao.js) and by the Audiência page (compartilhar.html).
// The same two helps the client's page has: a relay for networks that block the direct way, and asking the database
// directly for the answer, because the library's live channel can be late and the broadcaster only waits a few seconds.
import { deleteDoc, doc, collection, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const SERVIDORES = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
const BANCO = "https://firestore.googleapis.com/v1/projects/escritorio-f20fa/databases/(default)/documents/", CAMINHO = "https://rafaelgrubertadvocacia.pages.dev/caminho?c=";
const cedo = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]).catch(() => null);
export const direto = async (auth, caminho, opcoes = {}) => fetch(BANCO + caminho, { cache: "no-store", ...opcoes, headers: { Authorization: "Bearer " + await auth.currentUser.getIdToken(), "Content-Type": "application/json" } });

// The relay is given to whoever shows a record that exists: the team makes one, uses it and deletes it at once. The pass lasts 8 hours; a new one is asked for after 4.
let passe = null, passeEm = 0;
export function caminhoDaEquipe(auth) {
  if (passe && Date.now() - passeEm < 144e5) return passe;
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""); passeEm = Date.now();
  const pedir = async () => {
    const r = await direto(auth, "codigos?documentId=" + id, { method: "POST", body: JSON.stringify({ fields: { dono: { stringValue: auth.currentUser.uid }, sessao: { stringValue: "" }, em: { integerValue: String(Date.now()) } } }) }); if (!r.ok) return null;
    try { const c = await fetch(CAMINHO + id); return c.ok ? (await c.json()).iceServers : null; } finally { direto(auth, "codigos/" + id, { method: "DELETE" }).catch(() => {}); }
  };
  return passe = cedo(pedir(), 6000).then((s) => { if (!s) passe = null; return s || SERVIDORES; });
}
export const juntarRotas = (pc, reserva) => new Promise((ok) => { // waits until this computer knows its own addresses
  if (pc.iceGatheringState === "complete") return ok(); const lim = setTimeout(ok, reserva ? 7000 : 2500), fim = () => { clearTimeout(lim); ok(); };
  pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") fim(); });
  if (reserva) pc.addEventListener("icecandidate", (e) => { if (e.candidate && e.candidate.type === "relay") setTimeout(fim, 600); });
});

// One try. alvo = the broadcast (escritorio-telao/atual); f = { faixa(track), ligou(), caiu(), negou(), falhou() }. Gives back { pc, sessao, parar(), pedir(what) }.
// pedir talks to the broadcaster's computer by the same line as the picture: only it can make a code for the client.
export function receber(fs, auth, alvo, f) {
  let vivo = true, ref = null, ouvir = null, limite = 0; const eu = { pc: null, sessao: alvo.sessao, parar, pedir }, espera = new Map(); let canal = null, falhou = () => { if (vivo) { parar(); f.falhou(); } };
  function parar() { if (!vivo) return; vivo = false; clearTimeout(limite); if (ouvir) ouvir(); if (eu.pc) eu.pc.close(); if (ref) deleteDoc(ref).catch(() => {}); }
  async function pedir(d) {
    for (let k = 0; k < 50 && vivo && !(canal && canal.readyState === "open"); k++) await new Promise((ok) => setTimeout(ok, 100));
    if (!vivo || !canal || canal.readyState !== "open") throw new Error("sem-linha"); const k = crypto.randomUUID();
    return new Promise((ok, erro) => { const lim = setTimeout(() => { espera.delete(k); erro(new Error("sem-resposta")); }, 20000); espera.set(k, (r) => { clearTimeout(lim); espera.delete(k); if (r.erro) erro(new Error(r.erro)); else ok(r); }); canal.send(JSON.stringify({ ...d, k })); });
  }
  (async () => {
    const servidores = await caminhoDaEquipe(auth); if (!vivo) return; const pc = eu.pc = new RTCPeerConnection({ iceServers: servidores }); limite = setTimeout(falhou, 25000);
    canal = pc.createDataChannel("pedidos"); canal.addEventListener("message", (e) => { const r = JSON.parse(e.data), f = espera.get(r.k); if (f) f(r); });
    pc.addTransceiver("video", { direction: "recvonly" }); pc.addTransceiver("audio", { direction: "recvonly" }); pc.addEventListener("track", (e) => vivo && f.faixa(e.track));
    pc.addEventListener("connectionstatechange", () => { if (!vivo) return; const s = pc.connectionState; if (s === "connected") { clearTimeout(limite); f.ligou(); } else if (s === "disconnected") f.caiu(); else if (s === "failed") falhou(); });
    await pc.setLocalDescription(await pc.createOffer()); await juntarRotas(pc, servidores !== SERVIDORES); if (!vivo) return;
    const r = doc(collection(fs, "escritorio-telao-sinais")); await setDoc(r, { sessao: alvo.sessao, de: auth.currentUser.uid, dono: alvo.uid, oferta: pc.localDescription.sdp, em: Date.now() });
    if (!vivo) { deleteDoc(r).catch(() => {}); return; } ref = r; let ja = false;
    const chegou = (resposta, negado) => { if (!vivo || ja) return; if (negado) { ja = true; parar(); f.negou(); } else if (resposta) { ja = true; pc.setRemoteDescription({ type: "answer", sdp: resposta }).catch(falhou); } };
    ouvir = onSnapshot(r, (s) => { const d = s.exists() && s.data(); if (d) chegou(d.resposta, d.negado); }, () => {});
    while (vivo && !ja) { await new Promise((ok) => setTimeout(ok, 700)); if (!vivo || ja) break; const d = await cedo(direto(auth, "escritorio-telao-sinais/" + r.id).then((x) => (x.ok ? x.json() : null)), 4000); if (d && d.fields) chegou(d.fields.resposta && d.fields.resposta.stringValue, d.fields.negado && d.fields.negado.booleanValue); }
  })().catch((e) => { console.error(e); falhou(); });
  return eu;
}

// Whoever watches can also make the client's code: the same window the broadcaster has.
export async function mostrarParaCliente(linha) {
  const { lista } = await linha.pedir({ lista: true });
  window.top.escritorioCodigo({ lista: () => lista, criar: async (nome, telefone) => { const { n } = await linha.pedir({ nome, telefone }); if (n) lista.push({ n, nome, telefone }); return n; } });
}
export const SEM_CODIGO = "Não consegui abrir. Quem está transmitindo precisa atualizar a página e transmitir de novo.";
