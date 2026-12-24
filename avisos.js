// The Avisos page: turning on Telegram and choosing when to be told. The robot on the server sends the messages (it uses the same avisos-calculo.js).
import { collection, doc, updateDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { calcular, ajuste, podeVer as pode, tempo, diaDe, horaDe, somaDias } from "./avisos-calculo.js?v=10";

const FONTES = ["prazos", "custodias"], NOMES = { prazos: "Prazos", custodias: "Custódias", cobrancas: "Cobranças" };
export function criarAvisos({ el, svg, fs, auth, dialogo, cabeca, campo, recado, abrir: irPara, guardar, estado }) {
  const dados = { prazos: [], custodias: [], cobrancas: [] }; let soltas = [], pintar = () => {}, chegou = null;
  const eu = () => estado().eu, meu = () => eu().telegram, ehDono = () => eu().papel === "dono", gente = () => estado().equipe.filter((p) => p.ativo !== false), hoje = () => diaDe(new Date());
  const lista = () => { return calcular({ ...dados, cfg: estado().esc.avisos, equipe: gente() }); };

  function ligarFontes() {
    if (soltas.length) return;
    for (const f of FONTES) if (pode(eu(), f)) soltas.push(onSnapshot(collection(fs, f), (s) => { dados[f] = s.docs.map((d) => ({ id: d.id, ...d.data() })); pintar(); }, console.error));
    if (pode(eu(), "cobrancas")) soltas.push(onSnapshot(doc(fs, "agenda-cobrancas", auth.currentUser.uid), (s) => { dados.cobrancas = s.exists() ? [{ email: eu().email, itens: s.data().itens }] : []; pintar(); }, console.error));
  }
  function soltar() { soltas.forEach((f) => f()); soltas = []; dados.prazos = []; dados.custodias = []; dados.cobrancas = []; pintar = () => {}; chegou = null; }

  // ---------- the robot ----------
  async function pedir(acao) {
    const r = await fetch(estado().esc.robo, { method: "POST", headers: { Authorization: "Bearer " + (await auth.currentUser.getIdToken()), "Content-Type": "application/json" }, body: JSON.stringify({ acao }) }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.motivo || "falhou"), { motivo: j.motivo }); return j;
  }
  async function testar(b) {
    b.disabled = true; try { await pedir("teste"); recado("Mandei. Olhe o seu Telegram."); } catch (e) { console.error(e); recado(e.motivo === "desligado" ? "O seu Telegram está desligado. Ligue de novo." : "O robô não respondeu. Tente de novo em instantes."); } b.disabled = false;
  }

  // ---------- turning on: one step at a time, one set of steps for the phone and another for the computer ----------
  const gravarMeu = (v) => updateDoc(doc(fs, "acessos", eu().email), { telegram: v });
  const topoTg = () => el("div.tg-topo", el("div.av", svg(SINO)), el("div", el("b", "Avisos do escritório"), el("small", "robô")));
  const lista1 = (...x) => el("ol.guia-lista", x.map((y) => el("li", y)));
  let tipo = matchMedia("(pointer: coarse)").matches || innerWidth <= 760 ? "cel" : "pc";
  function guia() {
    let n = 0, conversa = null, falha = ""; const corpo = el("div.miolo.guia"), d = dialogo(corpo); d.addEventListener("close", () => { chegou = null; pintar(); });
    chegou = () => { if (meu() && n < 3) ir(3); }; // the robot wrote my record: it worked
    const buscar = () => { falha = ""; pedir("ligar").then((r) => { conversa = r; }, (e) => { console.error(e); falha = "O robô não respondeu. Tente de novo em instantes."; }).finally(() => { if (n === 1 && d.open) mostrar(); }); }; buscar();
    const link = () => (tipo === "cel" ? "https://t.me/" + conversa.robo + "?start=" + conversa.codigo : "https://web.telegram.org/k/#?tgaddr=" + encodeURIComponent("tg://resolve?domain=" + conversa.robo + "&start=" + conversa.codigo));
    const ir = (k) => { n = k; mostrar(); d.scrollTop = 0; corpo.querySelector("h2").focus(); };
    function mostrar() {
      const cel = tipo === "cel", seg = el("div.seg.guia-seg", { role: "radiogroup", ariaLabel: "Onde você está fazendo" }, [["cel", "No celular"], ["pc", "No computador"]].map(([v, t]) => el("label", el("input", { type: "radio", name: "guia-tipo", checked: tipo === v, onchange: () => { tipo = v; mostrar(); } }), t)));
      const [titulo, pe, ...x] = [ter, abrir, confirmar, pronto][n](cel), fim = n === 3;
      corpo.replaceChildren(...[el("div.guia-topo", el("span", fim ? "Tudo pronto" : "Passo " + (n + 1) + " de 3"), !fim && el("button.guia-x", { onclick: () => d.close() }, "Fechar")), el("div.guia-barra", el("i", { style: "width:" + (fim ? 100 : (n * 100) / 3 + 12) + "%" })), n < 2 && seg, el("h2", { tabIndex: -1 }, titulo), ...x.filter(Boolean), el("div.guia-pe", n && !fim ? el("button", { onclick: () => ir(n - 1) }, "Voltar") : el("span"), pe || "")].filter(Boolean));
    }
    const prim = (t, f) => el("button.prim", { onclick: f }, t);
    const ter = (cel) => cel ? ["Tenha o Telegram no celular", prim("Já tenho, continuar", () => ir(1)), el("p", "O Telegram é um aplicativo de mensagens grátis, parecido com o WhatsApp. É por ele que os avisos chegam."), el("p", el("b", "Já usa neste celular?"), " Aperte o botão verde."), el("p", el("b", "Ainda não tem?"), " Faça assim:"), lista1("Toque em Instalar o Telegram, aqui embaixo.", "Abra o aplicativo e coloque o número do seu celular.", "Digite o código que chegar. Depois volte para esta tela."), el("div.acoes", el("a.bt", { href: "https://telegram.org/dl", target: "_blank", rel: "noopener" }, "Instalar o Telegram"))]
      : ["Abra o Telegram no computador", prim("Já abri, continuar", () => ir(1)), el("p", "Clique no botão abaixo. O Telegram abre em outra aba e esta tela continua aqui."), el("div.acoes", el("a.bt", { href: "https://web.telegram.org/k/", target: "_blank", rel: "noopener" }, "Abrir o Telegram")), el("p", el("b", "Apareceram as suas conversas?"), " Volte para esta aba e aperte o botão verde."), el("p", el("b", "Apareceu um QR Code?"), " Faça assim:"), lista1("Pegue o celular e abra o Telegram.", "Entre em Configurações (no iPhone, Ajustes).", "Toque em Dispositivos e depois em Conectar dispositivo.", "Aponte a câmera para o QR Code na tela do computador."), el("p.dica", "Ainda não tem Telegram? Escolha No celular, aqui em cima, para ver como instalar.")];
    const abrir = (cel) => ["Aperte Iniciar na conversa do robô", conversa ? el("a.bt.prim", { href: link(), target: "_blank", rel: "noopener", onclick: () => setTimeout(() => n === 1 && ir(2), 300) }, "Abrir a conversa") : falha ? prim("Tentar de novo", () => { buscar(); mostrar(); }) : el("button.prim", { disabled: true }, "Preparando…"), falha && el("p.erro", { role: "alert" }, falha), el("p", "O botão verde abre esta conversa no Telegram:"), el("div.tg", topoTg(), el("div.tg-corpo", el("p.tg-vazio", "Aqui chegam os prazos, custódias e cobranças do escritório."), el("div.tg-ini", { ariaHidden: "true" }, "INICIAR"))),
      lista1(cel ? "Toque em Abrir a conversa. Se o celular perguntar, escolha abrir no Telegram." : "Clique em Abrir a conversa. Ela abre na aba do Telegram.", el("span", (cel ? "Toque em " : "Clique em "), el("b", "Iniciar"), ", embaixo na conversa. Em alguns aparelhos está escrito Start."), cel ? "Volte para esta tela." : "Volte para esta aba.")];
    const confirmar = (cel) => ["Agora aperte Iniciar", null, el("p", "É na conversa que abriu no Telegram. Assim que você apertar, esta tela confirma sozinha."), el("p.guia-espera", { role: "status" }, "Esperando você apertar Iniciar…"), el("p", el("b", "Não deu certo?")), el("ul.guia-ajuda", el("li", "O Telegram não abriu: aperte Voltar e abra a conversa de novo."), el("li", cel ? "Abriu uma página da internet: toque no botão azul que aparece nela." : "Apareceu um QR Code: volte ao passo 1 e veja como entrar."), el("li", "Não achou o botão Iniciar: feche a conversa, aperte Voltar e abra por aqui de novo.")), tipo === "pc" && conversa && el("p.dica", "Tem o Telegram instalado no computador? ", el("a", { href: "https://t.me/" + conversa.robo + "?start=" + conversa.codigo, target: "_blank", rel: "noopener", style: "color:inherit" }, "Abrir por ele"))];
    const pronto = () => ["Seu Telegram está ligado", prim("Concluir", () => d.close()), el("p", "O robô já mandou a primeira mensagem para você:"), el("div.tg", topoTg(), el("div.tg-corpo", el("div.tg-msg", el("b", "Tudo certo, " + (eu().curto || eu().nome) + "!"), el("span", "Os avisos do escritório vão chegar aqui.")))), el("p", "Não precisa fazer mais nada. Os avisos chegam mesmo com o sistema fechado.")];
    mostrar();
  }

  // ---------- the page ----------
  const quandoTxt = (q) => { const d = diaDe(q), h = horaDe(q); return (d === hoje() ? "Hoje" : d === somaDias(hoje(), 1) ? "Amanhã" : q.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "").replace(/^./, (c) => c.toUpperCase())) + ", " + h; };
  function pagina() {
    ligarFontes(); const { esc } = estado(), adm = ehDono(), c = ajuste(esc.avisos), salvar = () => guardar({ avisos: c }).then(() => pintar());
    const fichas = (itens) => el("div.fichas", itens.map(([t, v, muda]) => el("label", el("input", { type: "checkbox", checked: v, disabled: !adm, onchange: (e) => { muda(e.target.checked); salvar(); } }), el("span", t))));
    const na = (o, k, v) => (on) => { o[k] = on ? [...new Set([...o[k], v])].sort((a, b) => b - a) : o[k].filter((x) => x !== v); };
    const dias = (o, l) => l.map((k) => [k === 0 ? "No dia" : k === 1 ? "1 dia antes" : k + " dias antes", o.dias.includes(k), na(o, "dias", k)]);
    const tipo = (k, texto, ...x) => { const o = c[k], miolo = el("div.aviso-miolo", { hidden: !o.ligado }, ...x); return pode(eu(), k) && el("div.aviso-tipo", el("label.chave", el("span", el("b", NOMES[k]), el("small", texto)), el("input", { type: "checkbox", role: "switch", checked: o.ligado, disabled: !adm, ariaLabel: "Avisar sobre " + NOMES[k].toLowerCase(), onchange: (e) => { o.ligado = e.target.checked; miolo.hidden = !o.ligado; salvar(); } })), miolo); };
    const para = el("select", { disabled: !adm, onchange: () => { c.prazos.para = para.value; salvar(); } }, el("option", { value: "quem" }, "Só quem vai fazer"), el("option", { value: "todos" }, "Todos que usam Prazos")); para.value = c.prazos.para;
    const hora = el("select", { disabled: !adm, onchange: () => { c.hora = hora.value; salvar(); } }, ["06:00", "07:00", "08:00", "09:00", "10:00", "12:00", "18:00", "20:00"].map((h) => el("option", h))); hora.value = c.hora;
    const quando = el("div.bloco", el("h2", "Quando avisar"), el("p.dica", adm ? "Vale para todo o escritório. Salva sozinho." : "Quem administra o escritório escolhe estes horários."),
      el("div", tipo("prazos", "Pode marcar mais de um", fichas([...dias(c.prazos, [10, 5, 3, 2, 1, 0]), ["Todo dia, se atrasar", c.prazos.atraso, (v) => { c.prazos.atraso = v; }]]), campo("Quem recebe", para)),
        tipo("custodias", "Antes de cada audiência", fichas([["Na véspera", c.custodias.vespera, (v) => { c.custodias.vespera = v; }], ...[180, 120, 60, 30].map((m) => [tempo(m) + " antes", c.custodias.min.includes(m), na(c.custodias, "min", m)])])),
        tipo("cobrancas", "Cada pessoa recebe só as próprias", fichas([...dias(c.cobrancas, [5, 3, 1, 0]), ["1 dia depois, se não pagar", c.cobrancas.atraso, (v) => { c.cobrancas.atraso = v; }]]))),
      el("div.hora-aviso", campo("Horário dos avisos do dia", hora, "As custódias com horas ou minutos antes saem na hora certa delas.")));
    const topo = el("div"), prox = el("div.bloco");
    pintar = () => { if (chegou) chegou(); if (!topo.isConnected && topo.dataset.foi) return; topo.dataset.foi = 1; if (!eu() || !estado().esc) return; topo.replaceChildren(blocoMeu(adm)); prox.replaceChildren(...proximos(adm)); };
    pintar(); return [cabeca("Avisos no Telegram", "Cada pessoa recebe no celular, mesmo sem ninguém abrir o sistema."), topo, quando, prox];
  }
  function blocoMeu(adm) {
    const t = meu(), eq = gente().filter((p) => ["prazos", "custodias", "cobrancas"].some((f) => pode(p, f))), nomes = (l) => l.map((p) => p.curto || p.nome).join(", "), lig = eq.filter((p) => p.telegram), falta = eq.filter((p) => !p.telegram);
    if (!estado().esc.robo) return el("div.bloco", el("h2", "Seu Telegram"), el("p", adm ? "Falta ligar o robô. É uma vez só, em Ajustes." : "O robô ainda não foi ligado por quem administra o escritório."), adm && el("div.acoes", el("button.prim", { onclick: () => irPara("ajustes") }, "Abrir Ajustes")));
    return el("div.bloco", el("div.tg-meu", el("div", el("h2", "Seu Telegram"), el("p", t ? [el("span.selo.ok", "Ligado"), " " + t.nome] : "Ainda não está ligado. A gente mostra cada passo.")),
      el("div.acoes", t ? [el("button", { onclick: (e) => testar(e.currentTarget) }, "Mandar um teste"), el("button.perigo", { onclick: () => gravarMeu(null).catch(() => recado("Não consegui desligar. Tente de novo.")) }, "Desligar")] : el("button.prim", { onclick: guia }, "Ligar meu Telegram"))),
      adm && eq.length > 1 && el("p.dica.tg-equipe", (lig.length ? "Já ligaram: " + nomes(lig) + ". " : "") + (falta.length ? "Ainda não ligaram: " + nomes(falta) + "." : "")));
  }
  function proximos(adm) {
    const t = Date.now(), l = lista().filter((a) => a.quando > t && (adm || a.para.includes(eu().email))).slice(0, 6), eq = gente();
    if (!l.length) return [el("h2", "Próximos avisos"), el("p.dica", "Nenhum aviso marcado. Quando houver prazo, custódia ou cobrança chegando, aparece aqui.")];
    const nomes = (x) => (x.para.length === eq.length && eq.length > 1 ? "toda a equipe" : x.para.map((e) => (eq.find((p) => p.email === e) || {}).curto || e).join(", "));
    return [el("h2", "Próximos avisos"), el("p.dica", "O que vai sair, quando e para quem."), el("ul.tg-lista", l.map((x) => el("li", el("small", quandoTxt(x.quando)), el("div", el("b", x.titulo), el("span", x.linhas[0]), el("small", "Para " + nomes(x))))))];
  }
  return { pagina, soltar, atualizar: () => pintar() };
}
export const SINO = '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15z"/><path d="M10 20.500a2.200 2.200 0 0 0 4 0"/>';
