// The big screen: who is broadcasting, the window to start a broadcast, and watching from an armchair.
// The broadcasting itself is in transmissao.js, which runs in the outer page.
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, setDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { $, el, estado, fs, auth, online, toast, renderLista } from "./comum.js";
import { CADEIRAS } from "./mapa.js";

const SERVIDORES = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
const SEM_SINAL_MS = 150000; // the broadcaster confirms every 20 s (up to 1 min when the tab is in the background)
let vivo = null, visto = { ativo: 0, em: 0 }, cadeira = null, h = null; // h = what the view can do: { irParaCadeira, levantar, pintar(name), video(element), naSala() }

// ---------- the outer page ----------
const fora = (() => { try { return window.top.document && window.top; } catch (e) { return window; } })();
const pronta = new Promise((ok, erro) => {
  if (fora.escritorioTransmissao) return ok();
  const s = fora.document.createElement("script"); s.type = "module"; s.src = new URL("./transmissao.js", import.meta.url).href + new URL(import.meta.url).search; s.onload = () => ok(); s.onerror = erro; fora.document.head.appendChild(s);
}); pronta.catch(() => {});
const transmitindo = () => !!(fora.escritorioTransmissao && fora.escritorioTransmissao.ativa());

// ---------- panels ----------
document.body.insertAdjacentHTML("beforeend", `
<div class="painel sentado" id="sentado" hidden><span id="sentado-txt" role="status"></span><button type="button" id="sentado-sair">Levantar da cadeira</button></div>
<div class="painel gravando" id="gravando" hidden><i></i><span id="gravando-txt"></span><button type="button" id="gravando-parar">Parar gravação</button></div>
<div class="assistir" id="assistir" role="dialog" aria-label="Audiência ao vivo" hidden>
  <div class="barra"><span class="aovivo"><i></i>Ao vivo</span><b id="assistir-quem"></b><button type="button" id="assistir-gravar" hidden>Gravar</button><button type="button" id="assistir-som" hidden>Ligar o som</button><button type="button" id="assistir-cheia">Tela cheia</button><button type="button" id="assistir-sair">Levantar da cadeira</button></div>
  <div class="palco-video"><video id="assistir-video" playsinline autoplay></video><div class="espera" id="assistir-espera"><p id="assistir-msg" role="status"></p><button type="button" id="assistir-denovo" hidden>Tentar de novo</button></div></div>
</div>
<div class="recorte" id="transmitir" hidden>
  <div class="caixa larga" role="dialog" aria-labelledby="tr-titulo">
    <h2 id="tr-titulo">Transmitir uma audiência</h2>
    <p>Entre na audiência pelo Zoom. Depois clique em “Escolher a tela”, marque <b>Tela inteira</b> e ligue <b>Compartilhar também o áudio do sistema</b>, para a equipe ouvir.</p>
    <label class="marca"><input type="checkbox" id="tr-mic" checked><span>Enviar também a minha voz<small>Silenciar no Zoom não silencia aqui. Para isso, use o botão do microfone na barra da transmissão.</small></span></label>
    <fieldset><legend>Quem pode assistir</legend>
      <label class="marca"><input type="radio" name="tr-quem" value="todos" checked><span>Toda a equipe</span></label>
      <label class="marca"><input type="radio" name="tr-quem" value="alguns"><span>Só quem eu escolher</span></label>
      <div class="pessoas" id="tr-pessoas" hidden></div>
    </fieldset>
    <p class="erro" id="tr-erro" role="alert" hidden></p>
    <div class="acoes"><button type="button" id="tr-cancelar">Cancelar</button><button type="button" class="primary" id="tr-ir">Escolher a tela</button></div>
  </div>
</div>`);
const chamada = el("button", "chamada"); chamada.type = "button"; chamada.hidden = true;
chamada.addEventListener("click", () => {
  if (cadeira || !h) return; if (h.naSala()) { clicarTelao(); return; } const livre = [2, 5, 1, 6, 3, 4, 8, 11, 7, 12, 9, 10].map((n) => CADEIRAS[n - 1]).find((c) => !cadeiraOcupada(c.n));
  if (livre) h.irParaCadeira(livre); else toast("Todas as cadeiras estão ocupadas.");
});
export const quemTransmite = () => vivo && vivo.uid;
export function cadeiraOcupada(n) { for (const [, d] of estado.outros) if (online(d) && d.cadeira === n) return d.nome || "Alguém"; return null; }

// ---------- broadcasting ----------
export function clicarTelao() {
  if (transmitindo()) { aberto = true; atualizar(); return; }
  if (vivo) { aberto = true; atualizar(); return; }
  if (!navigator.mediaDevices || !fora.navigator.mediaDevices.getDisplayMedia) { toast("Para transmitir, abra o escritório virtual no computador."); return; }
  const lista = $("tr-pessoas"); lista.replaceChildren();
  [...estado.outros.entries()].sort((a, b) => (a[1].nome || "").localeCompare(b[1].nome || "")).forEach(([uid, d]) => { const l = el("label", "marca"), c = el("input"); c.type = "checkbox"; c.value = uid; l.append(c, el("span", null, d.nome || "Alguém")); lista.appendChild(l); });
  if (!lista.children.length) lista.appendChild(el("p", null, "Ninguém mais entrou no escritório virtual ainda."));
  $("tr-erro").hidden = true; $("transmitir").hidden = false; $("tr-ir").focus();
}
const fecharTransmitir = () => { $("transmitir").hidden = true; };
$("tr-cancelar").addEventListener("click", fecharTransmitir);
document.querySelectorAll('[name="tr-quem"]').forEach((r) => r.addEventListener("change", () => { $("tr-pessoas").hidden = document.querySelector('[name="tr-quem"]:checked').value !== "alguns"; }));
$("tr-ir").addEventListener("click", async () => {
  const erro = (m) => { $("tr-erro").textContent = m; $("tr-erro").hidden = false; };
  const alguns = document.querySelector('[name="tr-quem"]:checked').value === "alguns", pode = alguns ? [...$("tr-pessoas").querySelectorAll("input:checked")].map((c) => c.value) : null;
  if (alguns && !pode.length) { erro("Escolha pelo menos uma pessoa."); return; }
  if (vivo) { erro(vivo.nome + " acabou de começar uma transmissão."); return; }
  if (!fora.escritorioTransmissao) { erro("Ainda carregando. Tente de novo em alguns segundos."); return; }
  $("tr-ir").disabled = true;
  try {
    const r = await fora.escritorioTransmissao.iniciar({ nome: estado.eu.nome || "Alguém", pode, comMicrofone: $("tr-mic").checked });
    fecharTransmitir();
    if (r) toast(!r.temSom ? "Transmitindo sem o som do Zoom. Para ter som, pare e escolha “Tela inteira” com o áudio ligado." : r.vozFalhou ? "Transmitindo, mas sem a sua voz: o navegador não liberou o microfone." : "Transmissão no ar.", 7000);
  } catch (e) {
    if (e && e.name === "NotAllowedError") erro("Nenhuma tela foi escolhida.");
    else { console.error(e); erro(e && e.code === "permission-denied" ? "Não deu para começar: outra pessoa está transmitindo ou falta atualizar as regras do Firebase." : "Não deu para começar a transmissão. Tente de novo."); }
  } finally { $("tr-ir").disabled = false; }
});

// ---------- watching ----------
// Whoever is in the big-screen room receives the video, and it plays on the screen itself without sound.
// Clicking the screen or sitting in an armchair opens the same video large, with sound.
const mini = el("video", "mini"); mini.muted = true; mini.playsInline = true; mini.autoplay = true; mini.setAttribute("muted", ""); mini.setAttribute("aria-hidden", "true"); document.body.appendChild(mini);
let c = null, tentativas = 0, desistiu = "", negado = false, aberto = false, naSalaEm = -1e9; // c = my connection { pc, sessao, ref, parar, limite }; desistiu = broadcast I stopped trying to receive
const juntarRotas = (pc) => new Promise((ok) => { if (pc.iceGatheringState === "complete") return ok(); const lim = setTimeout(ok, 2500); pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(lim); ok(); } }); });
function mensagem(m, denovo) { $("assistir-espera").hidden = !m; $("assistir-msg").textContent = m || ""; $("assistir-denovo").hidden = !denovo; }
// The broadcaster sees the same picture on the screen, straight from this computer.
let minha = null;
function mostrarMinha() {
  const f = transmitindo() && fora.escritorioTransmissao.imagem ? fora.escritorioTransmissao.imagem() : null; if (f === minha) return; minha = f;
  mini.srcObject = f ? new MediaStream([f]) : null; if (f) mini.play().catch(() => {}); h.video(f ? mini : null);
}
function tocarMinha() { const v = $("assistir-video"); v.srcObject = mini.srcObject; v.muted = true; $("assistir-som").hidden = true; mensagem(""); v.play().catch(() => {}); } // without sound, or it would echo
let linhaTelao = "";
function legenda() {
  const l = negado ? "Só para quem foi escolhido" : vivo && desistiu === vivo.sessao ? "Sem imagem. Clique aqui para tentar de novo" : "Carregando a imagem…";
  if (vivo && l !== linhaTelao) { linhaTelao = l; h.pintar(vivo.nome, l); }
}
// ---------- recording what I am watching ----------
// It goes on when the large view closes or I walk away; it stops with the button, with the broadcast or on leaving the virtual office.
let gravacao = null, querGravar = ""; // querGravar = the broadcast I asked to record; if the connection drops, a new file starts when it comes back
const T = () => fora.escritorioTransmissao, podeGravar = () => !!(T() && T().podeGravar && T().podeGravar());
function comecarGravacao() {
  if (!c || gravacao || !mini.srcObject || !mini.srcObject.getVideoTracks().length) return;
  try { const g = gravacao = T().gravar(mini.srcObject, (ok) => { if (gravacao === g) gravacao = null; toast(ok ? "Gravação baixada. Veja na pasta Downloads." : "Não deu para salvar a gravação.", 5000); atualizar(); }); }
  catch (e) { console.error(e); querGravar = ""; toast("Não deu para gravar neste navegador."); }
}
function pararGravacao() { const g = gravacao; gravacao = null; if (g) g.parar(); }
function alternarGravacao() {
  if (transmitindo()) T().alternarGravacao();
  else if (querGravar) { querGravar = ""; pararGravacao(); }
  else if (vivo && c && c.pc.connectionState === "connected") { querGravar = vivo.sessao; comecarGravacao(); }
  else toast("Espere a imagem aparecer para gravar.");
  atualizar();
}
["assistir-gravar", "gravando-parar"].forEach((id) => $(id).addEventListener("click", alternarGravacao));
function mostrarGravacao(ver, propria) {
  const g = propria ? T().minhaGravacao() : gravacao, b = $("assistir-gravar"); b.hidden = !podeGravar() || !(propria || (c && c.pc.connectionState === "connected") || querGravar);
  b.textContent = g ? "Parar gravação " + T().tempo(g) : querGravar && !propria ? "Parar gravação" : "Gravar"; b.classList.toggle("on", !!g);
  $("gravando").hidden = propria || ver || !querGravar; if (!$("gravando").hidden) $("gravando-txt").textContent = g ? "Gravando " + T().tempo(g) : "Reconectando para gravar…";
}
function desconectar() { pararGravacao(); const a = c; c = null; if (!a) return; clearTimeout(a.limite); if (a.parar) a.parar(); a.pc.close(); if (a.ref) deleteDoc(a.ref).catch(() => {}); $("assistir-video").srcObject = mini.srcObject = null; h.video(null); }
function tocarGrande() { // with sound; if the browser blocks it, silent with a button to turn the sound on
  const v = $("assistir-video"); if (!c) return; v.muted = false; $("assistir-som").hidden = true;
  v.play().catch((x) => { if (x.name === "NotAllowedError" && aberta()) { v.muted = true; v.play().catch(() => {}); $("assistir-som").hidden = false; } });
}
async function conectarVideo() {
  desconectar(); const alvo = vivo, uid = estado.usuario.uid; mensagem("Conectando com " + alvo.nome + "…");
  const pc = new RTCPeerConnection({ iceServers: SERVIDORES }), eu = c = { pc, sessao: alvo.sessao };
  const falhou = () => { if (c !== eu) return; if (++tentativas < 3) { conectarVideo(); return; } desconectar(); desistiu = alvo.sessao; mensagem("Não consegui receber o vídeo. A internet daqui ou de " + alvo.nome + " pode estar bloqueando a ligação direta. Tente por outra rede.", true); };
  eu.limite = setTimeout(falhou, 20000);
  pc.addTransceiver("video", { direction: "recvonly" }); pc.addTransceiver("audio", { direction: "recvonly" });
  const fluxo = new MediaStream(); $("assistir-video").srcObject = mini.srcObject = fluxo; $("assistir-video").muted = true;
  pc.addEventListener("track", (e) => { fluxo.addTrack(e.track); mini.play().catch(() => {}); if (aberta()) tocarGrande(); });
  pc.addEventListener("connectionstatechange", () => {
    if (c !== eu) return;
    if (pc.connectionState === "connected") { clearTimeout(eu.limite); tentativas = 0; mensagem(""); h.video(mini); if (querGravar === eu.sessao) comecarGravacao(); }
    else if (pc.connectionState === "disconnected") mensagem("A internet falhou. Reconectando…");
    else if (pc.connectionState === "failed") falhou();
  });
  try {
    await pc.setLocalDescription(await pc.createOffer()); await juntarRotas(pc); if (c !== eu) return;
    const ref = doc(collection(fs, "escritorio-telao-sinais"));
    await setDoc(ref, { sessao: alvo.sessao, de: uid, dono: alvo.uid, oferta: pc.localDescription.sdp, em: Date.now() });
    if (c !== eu) { deleteDoc(ref).catch(() => {}); return; }
    eu.ref = ref; let respondida = false;
    eu.parar = onSnapshot(ref, (s) => {
      const d = s.exists() && s.data(); if (!d || c !== eu) return;
      if (d.negado) { negado = true; desconectar(); desistiu = alvo.sessao; mensagem(alvo.nome + " escolheu quem pode assistir a esta audiência, e você não está na lista."); return; }
      if (d.resposta && !respondida) { respondida = true; pc.setRemoteDescription({ type: "answer", sdp: d.resposta }).catch(falhou); }
    }, falhou);
  } catch (e) { console.error(e); falhou(); }
}
$("assistir-denovo").addEventListener("click", () => { tentativas = 0; desistiu = ""; if (vivo) conectarVideo(); });
$("assistir-som").addEventListener("click", () => { const v = $("assistir-video"); v.muted = false; v.play().catch(() => {}); $("assistir-som").hidden = true; });
$("assistir-cheia").addEventListener("click", () => {
  const a = $("assistir"), v = $("assistir-video");
  if (document.fullscreenElement) document.exitFullscreen(); else if (a.requestFullscreen) a.requestFullscreen().catch(() => {}); else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
});
document.addEventListener("fullscreenchange", () => { $("assistir-cheia").textContent = document.fullscreenElement ? "Sair da tela cheia" : "Tela cheia"; });
["assistir-sair", "sentado-sair"].forEach((id) => $(id).addEventListener("click", sairDoVideo));
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("transmitir").hidden) fecharTransmitir(); else if ((cadeira || aberto) && !document.fullscreenElement) sairDoVideo();
});

// While watching, the office covers the whole window, menu included.
const moldura = (() => { try { return window.frameElement; } catch (e) { return null; } })();
function ocuparJanela(sim) { if (moldura) moldura.style.cssText = sim ? "position:fixed;inset:0;width:100%;height:100%;z-index:80" : ""; }

const aberta = () => !$("assistir").hidden;
function atualizar() {
  mostrarMinha(); legenda(); if ((c || minha) && mini.paused) mini.play().catch(() => {});
  const posso = !!vivo && !transmitindo(), propria = !!minha && transmitindo(), ver = posso ? aberto || !!cadeira : propria && aberto; if (!posso && !propria) aberto = false; // propria = the broadcaster looking at their own broadcast
  if (h.naSala()) naSalaEm = performance.now();
  if (querGravar && (!vivo || querGravar !== vivo.sessao || desistiu === querGravar)) { querGravar = ""; pararGravacao(); }
  const quero = posso && (ver || !!querGravar || performance.now() - naSalaEm < 8000); // a few seconds of patience for whoever just steps out
  if (!quero) { if (c) desconectar(); } else if ((!c || c.sessao !== vivo.sessao) && desistiu !== vivo.sessao) { tentativas = 0; conectarVideo(); }
  if (ver) {
    $("assistir-quem").textContent = propria ? "Sua transmissão" : "Audiência com " + vivo.nome; $("assistir-sair").textContent = cadeira ? "Levantar da cadeira" : "Fechar";
    if (!aberta()) { $("assistir").hidden = false; ocuparJanela(true); $("assistir-sair").focus({ preventScroll: true }); if (propria) tocarMinha(); else tocarGrande(); }
  } else if (aberta()) { $("assistir").hidden = true; $("assistir-video").pause(); if (!c) $("assistir-video").srcObject = null; ocuparJanela(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (!vivo) toast("A transmissão terminou."); }
  mostrarGravacao(ver, propria);
  $("sentado").hidden = !cadeira || ver;
  $("sentado-txt").textContent = transmitindo() ? "Você está transmitindo a audiência." : "Nenhuma audiência agora. Quando começar, abre aqui sozinha.";
  chamada.hidden = !posso || ver; chamada.textContent = vivo ? "Audiência ao vivo com " + vivo.nome + ". Assistir" : "";
}
function sairDoVideo() { aberto = false; if (cadeira) h.levantar(); atualizar(); }
export function sentarCadeira(n) { cadeira = n; aberto = false; atualizar(); }
export function sairDaCadeira() { if (!cadeira) return; cadeira = null; atualizar(); }

export function ligarTelao(acoes) {
  h = acoes; $("quem").appendChild(chamada); let ultimo = null, parar = null;
  const ver = () => {
    const d = ultimo, ok = d && d.sessao && d.ativo && Date.now() - visto.em < SEM_SINAL_MS, antes = vivo;
    vivo = ok ? d : null; estado.aoVivo = !!vivo;
    if ((antes && antes.sessao) !== (vivo && vivo.sessao)) { negado = false; linhaTelao = ""; if (!vivo) h.pintar(null); renderLista(); if (vivo && !cadeira && !transmitindo()) toast(vivo.nome + " começou a transmitir uma audiência."); }
    atualizar();
  };
  onAuthStateChanged(auth, (u) => {
    if (parar) { parar(); parar = null; } if (!u) { ultimo = null; ver(); return; }
    parar = onSnapshot(doc(fs, "escritorio-telao", "atual"), (s) => {
      const d = s.exists() ? s.data() : null;
      // counted on this computer's clock from the moment a new confirmation arrives, so a wrong clock does not matter;
      // only the very first one is compared with the time, to ignore a broadcast that was cut off long ago
      if (d && d.ativo !== visto.ativo) { const velho = !visto.ativo && Date.now() - d.ativo > 600000; visto = { ativo: d.ativo, em: velho ? 0 : Date.now() }; }
      ultimo = d; ver();
    }, () => {});
  });
  setInterval(ver, 15000); setInterval(atualizar, 700);
}
addEventListener("pagehide", () => { desconectar(); ocuparJanela(false); });
