// The "Estatísticas" tab: one month at a time, always next to the month before it, plus the last 12 months.
// A custody belongs to the month it was closed in. Nothing here is stored: everything is counted from the list.
const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const NS = "http://www.w3.org/2000/svg";
const el = (t, c, ...f) => { const e = document.createElement(t); if (c) e.className = c; e.append(...f.flat().filter((x) => x != null && x !== false)); return e; };
const s = (t, a, ...f) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); e.append(...f); return e; };
const mais = (ym, n) => { const [a, m] = ym.split("-").map(Number), d = new Date(a, m - 1 + n, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
const nome = (ym) => MES[+ym.slice(5) - 1], curto = (ym) => nome(ym).slice(0, 3), cheio = (ym) => nome(ym) + " de " + ym.slice(0, 4), Mai = (t) => t[0].toUpperCase() + t.slice(1);
const real = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const realCurto = (v) => (v >= 1000 ? "R$ " + (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil" : "R$ " + Math.round(v));
const dec = (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }), pct = (v) => Math.round(v) + "%", cust = (n) => n + (n === 1 ? " custódia" : " custódias");

let mes = "", ver = "n", tira = null;
export function desenhar(caixa, lista, u) {
  if (tira) tira.disconnect();
  const agora = u.hoje().slice(0, 7), diaHoje = +u.hoje().slice(8), dia = (c) => +(c.dataFechamento || c.criadoEm || "").slice(8, 10) || 1;
  if (!mes || mes > agora) mes = agora;
  const recebido = (c) => u.pagou(c) ? Number(c.valor) || 0 : u.parcelado(c) ? Math.min(Number(c.valorPago) || 0, Number(c.valor) || 0) : 0;
  const falta = (c) => u.devePagar(c) ? Math.max(0, (Number(c.valor) || 0) - recebido(c)) : 0;
  const soma = (l, f) => l.reduce((t, c) => t + f(c), 0);
  const contas = (l) => { const alv = l.filter(u.comAlvara).length, preso = l.filter((c) => c.resultado === "presa").length, v = soma(l, (c) => Number(c.valor) || 0);
    return { n: l.length, valor: v, medio: l.length ? v / l.length : null, alv, preso, aguarda: l.length - alv - preso, taxa: alv + preso ? alv / (alv + preso) * 100 : null, recebido: soma(l, recebido), falta: soma(l, falta) }; };
  const de = (ym, ate) => lista.filter((c) => u.mesDe(c) === ym && (!ate || dia(c) <= ate));
  const primeiro = lista.reduce((m, c) => (u.mesDe(c) < m ? u.mesDe(c) : m), agora);

  // The current month is still running, so it is measured against the same days of the month before.
  const parcial = mes === agora, ant = mais(mes, -1), A = contas(de(mes)), B = contas(de(ant, parcial ? diaHoje : 0)), temAnt = ant >= primeiro;

  // ---------- choose the month ----------
  const seta = (t, r, n, pode) => { const b = el("button", "mes-seta", t); b.type = "button"; b.setAttribute("aria-label", r); b.disabled = !pode; b.addEventListener("click", () => { mes = mais(mes, n); desenhar(caixa, lista, u); }); return b; };
  const topo = el("div", "est-topo", seta("‹", "Mês anterior", -1, mes > primeiro), el("h2", "", Mai(cheio(mes))), seta("›", "Próximo mês", 1, mes < agora));

  // ---------- the month in one sentence ----------
  const dif = (a, b) => (b ? (a - b) / b * 100 : null), d = dif(A.n, B.n);
  let frase, tom = "";
  if (!A.n && !B.n) frase = "Nenhuma custódia fechada em " + nome(mes) + (parcial ? " ainda" : "") + ".";
  else if (!temAnt) frase = Mai(nome(mes)) + " é o primeiro mês com custódias.";
  else if (d == null) { frase = Mai(nome(mes)) + " está melhor: " + nome(ant) + " não tinha nenhuma custódia" + (parcial ? " até o dia " + diaHoje : "") + "."; tom = "ok"; }
  else if (Math.round(d) === 0) frase = Mai(nome(mes)) + (parcial ? " está" : " foi") + " igual a " + nome(ant) + ".";
  else { frase = Mai(nome(mes)) + (parcial ? " está " : " foi ") + pct(Math.abs(d)) + (d > 0 ? " melhor" : " pior") + " que " + nome(ant) + "."; tom = d > 0 ? "ok" : "bad"; }
  const resumo = el("div", "est-frase " + tom, el("strong", "", frase), temAnt && (A.n || B.n) ? el("span", "", cust(A.n) + " contra " + B.n + (parcial ? " no mesmo período. Comparamos só até o dia " + diaHoje + ", para ficar justo." : " no mês anterior.")) : null);

  // ---------- numbers, each with its change ----------
  const bloco = (r, v, a, b, o = {}) => { let x = null; if (temAnt && a != null && b != null) { const p = o.pontos ? a - b : dif(a, b); if (p != null) { const q = Math.round(p), c = q === 0 ? "" : (q > 0) === !o.inverso ? "ok" : "bad"; x = el("span", "delta " + (o.neutro ? "" : c), q === 0 ? "Igual" : (q > 0 ? "▲ " : "▼ ") + Math.abs(q) + (o.pontos ? (Math.abs(q) === 1 ? " ponto" : " pontos") : "%")); } }
    return el("div", "stat", el("span", "label", r), el("span", "v", v), el("span", "s", x, x ? " " : null, o.obs || (x ? "contra " + nome(ant) : temAnt ? "Sem comparação com " + nome(ant) : ""))); };
  const nums = el("div", "est-nums",
    bloco("Custódias fechadas", String(A.n), A.n, B.n), bloco("Valor fechado", real(A.valor), A.valor, B.valor),
    bloco("Valor médio", A.medio == null ? "—" : real(A.medio), A.medio, B.medio), bloco("Conseguiram alvará", A.taxa == null ? "—" : pct(A.taxa), A.taxa, B.taxa, { pontos: true }));

  // ---------- last 12 months ----------
  const ms = []; for (let m = mais(agora, -11); m <= agora; m = mais(m, 1)) if (m >= primeiro || m > mais(agora, -6)) ms.push(m);
  const M = ms.map((m) => ({ m, ...contas(de(m)) })), OPC = { n: ["Quantidade", (c) => c.n, (v) => dec(v), (v) => cust(v)], valor: ["Valor", (c) => c.valor, realCurto, real], medio: ["Valor médio", (c) => c.medio, realCurto, real], taxa: ["Alvarás", (c) => c.taxa, pct, (v) => pct(v) + " com alvará"] };
  const [, pega, eixo, texto] = OPC[ver], fechados = M.filter((x) => x.m < agora && x.m >= primeiro && pega(x) != null), media = fechados.length ? soma(fechados, pega) / fechados.length : null;
  const botoes = el("div", "est-seg", Object.entries(OPC).map(([k, [t]]) => { const b = el("button", "", t); b.type = "button"; b.setAttribute("aria-pressed", String(k === ver)); b.addEventListener("click", () => { ver = k; desenhar(caixa, lista, u); caixa.querySelector(".est-seg [aria-pressed=true]").focus({ preventScroll: true }); }); return b; }));
  const g1 = el("div", "grafico"), p1 = painel("Mês a mês", media == null ? "A média aparece quando o primeiro mês terminar." : "Média de " + (ver === "n" ? dec(media) + " custódias por mês" : (ver === "taxa" ? pct(media) : real(media)) + " por mês") + (M.some((x) => x.m === agora) ? ", sem contar " + nome(agora) + ", que ainda não acabou." : "."), g1, botoes);

  // ---------- pace of the month ----------
  const nd = (ym) => new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate(), corre = (ym, fim) => { const q = Array(fim + 1).fill(0); de(ym).forEach((c) => { for (let i = dia(c); i <= fim; i++) q[i]++; }); return q; };
  const L1 = corre(mes, parcial ? diaHoje : nd(mes)), L0 = temAnt ? corre(ant, nd(ant)) : null, g2 = el("div", "grafico");
  const p2 = painel("Ritmo do mês", "Quantas custódias já tinham sido fechadas em cada dia.", g2, el("div", "est-leg", chave("a", Mai(nome(mes))), L0 && chave("b", Mai(nome(ant)))));

  // ---------- parts of a whole ----------
  const partes = (t, sub, l, fmt) => { const tot = soma(l, (x) => x[1]); if (!tot) return painel(t, sub, el("p", "est-vazio", "Ainda não há números neste mês."));
    return painel(t, sub, el("div", "est-pilha", el("div", "partes", l.filter((x) => x[1]).map(([r, v, c]) => { const p = el("i", c, v / tot >= 0.13 ? pct(v / tot * 100) : ""); p.style.flexGrow = v; dica(p, () => [fmt(v), r + ", " + pct(v / tot * 100)]); return p; })),
      el("dl", "partes-leg", l.map(([r, v, c]) => el("div", "", el("dt", "", el("i", c), r), el("dd", "", fmt(v))))))); };
  const p3 = partes("Resultado", "Das custódias fechadas em " + nome(mes) + ".", [["Receberam alvará", A.alv, "ok"], ["Ficaram presos", A.preso, "bad"], ["Aguardando", A.aguarda, "neutro"]], String);
  const p4 = partes("Pagamento", "Do que o cliente já deve: quem recebeu alvará ou combinou antecipado.", [["Já recebido", A.recebido, "ok"], ["Falta receber", A.falta, "warn"]], real);

  // ---------- most common ----------
  const topo5 = (t, campo) => { const m = new Map(); de(mes).forEach((c) => { const r = (c[campo] || "").trim().replace(/\s+/g, " "); if (!r) return; const k = r.toLowerCase(); m.set(k, { r: (m.get(k) || { r }).r, n: (m.get(k) || { n: 0 }).n + 1 }); });
    const l = [...m.values()].sort((a, b) => b.n - a.n || a.r.localeCompare(b.r)), max = l.length ? l[0].n : 1, resto = l.slice(5);
    if (!l.length) return painel(t, "", el("p", "est-vazio", "Ainda não há números neste mês."));
    return painel(t, resto.length ? "Os 5 primeiros. Mais " + resto.length + (resto.length === 1 ? " aparece" : " aparecem") + " com menos." : "", el("div", "barras", l.slice(0, 5).map((x) => { const b = el("i"); b.style.width = x.n / max * 100 + "%"; return el("div", "", el("span", "", x.r), el("span", "trilho", b), el("b", "", String(x.n))); }))); };

  // ---------- averages and the table ----------
  const F = M.filter((x) => x.m < agora && x.m >= primeiro), melhor = F.length ? F.reduce((a, b) => (b.n > a.n ? b : a)) : null, pior = F.length ? F.reduce((a, b) => (b.n < a.n ? b : a)) : null;
  const medias = F.length ? el("div", "est-nums", [["Média por mês", dec(soma(F, (x) => x.n) / F.length), "custódias"], ["Média de valor por mês", real(soma(F, (x) => x.valor) / F.length), "fechado"], ["Melhor mês", Mai(nome(melhor.m)), cust(melhor.n)], ["Mês mais fraco", Mai(nome(pior.m)), cust(pior.n)]].map(([a, b, c]) => el("div", "stat", el("span", "label", a), el("span", "v", b), el("span", "s", c)))) : null;
  const tab = el("table", "", el("thead", "", el("tr", "", ["Mês", "Custódias", "Mudou", "Valor fechado", "Valor médio", "Alvarás", "Recebido", "Falta receber"].map((t) => el("th", "", t)))), el("tbody", "", [...M].reverse().filter((x) => x.m >= primeiro).map((x) => {
    const q = x.m === agora ? contas(de(mais(x.m, -1), diaHoje)) : contas(de(mais(x.m, -1))), v = mais(x.m, -1) >= primeiro ? dif(x.n, q.n) : null, r = v == null ? null : Math.round(v);
    return el("tr", x.m === mes ? "sel" : "", el("td", "", Mai(curto(x.m)) + "/" + x.m.slice(0, 4) + (x.m === agora ? " (até hoje)" : "")), el("td", "", String(x.n)), el("td", "", r == null ? "—" : el("span", "delta " + (r > 0 ? "ok" : r < 0 ? "bad" : ""), r ? (r > 0 ? "▲ " : "▼ ") + Math.abs(r) + "%" : "Igual")), el("td", "", real(x.valor)), el("td", "", x.medio == null ? "—" : real(x.medio)), el("td", "", x.taxa == null ? "—" : pct(x.taxa)), el("td", "", real(x.recebido)), el("td", "", real(x.falta))); })));
  const p7 = painel("Todos os meses em números", "", el("div", "est-tab", tab));

  caixa.replaceChildren(topo, resumo, nums, el("div", "est-dois", p2, el("div", "est-pilha", p3, p4)), p1, medias || "", el("div", "est-dois iguais", topo5("Crimes mais comuns", "crime"), topo5("Fóruns com mais custódias", "forum")), p7);

  // ---------- drawing (again whenever the width changes) ----------
  const pintar = () => { colunas(g1); linhas(g2); }; tira = new ResizeObserver(pintar); tira.observe(g1); tira.observe(g2); pintar();

  function escala(max, inteiro) { if (max <= 0) max = 1; const b = 10 ** Math.floor(Math.log10(max / 4)), p = [1, 2, 2.5, 5, 10].map((k) => k * b).find((k) => max / k <= 4.001 && (!inteiro || k >= 1 && k % 1 === 0)) || (inteiro ? 1 : 10 * b); return { p, fim: Math.ceil(max / p - 1e-9) * p }; }
  function base(g, max, fmt, inteiro, H = 250) {
    const W = Math.max(280, g.clientWidth), e = escala(max, inteiro), marcas = []; for (let v = 0; v <= e.fim + 1e-9; v += e.p) marcas.push(v);
    const x0 = Math.max(...marcas.map((v) => fmt(v).length)) * 7.6 + 12, y = (v) => H - 28 - v / e.fim * (H - 28 - 26), sv = s("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "group" });
    marcas.forEach((v) => { sv.append(s("line", { x1: x0, x2: W, y1: y(v), y2: y(v), class: v ? "grade" : "chao" }), s("text", { x: x0 - 10, y: y(v) + 4, "text-anchor": "end" }, fmt(v))); }); return { W, H, x0, y, sv };
  }
  function colunas(g) {
    const vals = M.map((x) => pega(x) || 0), { W, H, x0, y, sv } = base(g, ver === "taxa" ? 100 : Math.max(...vals, media || 0), eixo, ver === "n"), f = (W - x0) / M.length, w = Math.min(24, f * 0.62), alto = Math.max(...vals);
    M.forEach((x, i) => { const v = vals[i], cx = x0 + f * i + f / 2, t = y(v), r = Math.min(4, y(0) - t), g0 = s("g", { class: "col" + (x.m === mes ? " sel" : ""), tabindex: 0, role: "button", "aria-label": cheio(x.m) + ": " + (pega(x) == null ? "sem número" : texto(v)) });
      g0.append(s("rect", { x: x0 + f * i, y: 0, width: f, height: H, class: "alvo" })); if (v > 0) g0.append(s("path", { d: `M${cx - w / 2} ${y(0)}V${t + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z` }));
      if (v > 0 && (x.m === mes || (v === alto && vals.indexOf(v) === i))) g0.append(s("text", { x: Math.min(W - eixo(v).length * 3.5, cx), y: t - 8, "text-anchor": "middle", class: "forte" }, eixo(v)));
      g0.append(s("text", { x: cx, y: H - 8, "text-anchor": "middle", class: x.m === mes ? "forte" : "" }, curto(x.m)));
      const ir = () => { if (x.m >= primeiro) { mes = x.m; desenhar(caixa, lista, u); } }; g0.addEventListener("click", ir); g0.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ir(); } });
      dica(g0, () => [pega(x) == null ? "Sem número" : texto(v), Mai(cheio(x.m))]); sv.append(g0); });
    if (media != null) sv.append(s("line", { x1: x0, x2: W, y1: y(media), y2: y(media), class: "media" })); g.replaceChildren(sv);
    if (media != null) g.append(el("div", "est-leg", chave("m", "Média: " + eixo(media)), el("span", "", "Clique em um mês para ver os números dele.")));
  }
  function linhas(g) {
    const fim = Math.max(nd(mes), L0 ? nd(ant) : 0), { W, H, x0, y, sv } = base(g, Math.max(...L1, ...(L0 || [0]), 1), String, true, innerWidth > 820 ? 350 : 250), x = (d) => x0 + 8 + (d - 1) / (fim - 1) * (W - x0 - 34);
    const traco = (l) => l.slice(1).map((v, i) => (i ? "L" : "M") + x(i + 1).toFixed(1) + " " + y(v).toFixed(1)).join("");
    [1, 5, 10, 15, 20, 25, fim].forEach((d) => sv.append(s("text", { x: x(d), y: H - 8, "text-anchor": "middle" }, String(d))));
    const ponta = (l, c) => { const d = l.length - 1; sv.append(s("circle", { cx: x(d), cy: y(l[d]), r: 5, class: "ponta " + c }), s("text", { x: x(d) + 10, y: y(l[d]) + 4, class: "forte" }, String(l[d]))); };
    if (L0) sv.append(s("path", { d: traco(L0), class: "linha b" })); sv.append(s("path", { d: traco(L1), class: "linha a" }));
    if (L0 && (Math.abs(x(L0.length - 1) - x(L1.length - 1)) > 26 || Math.abs(y(L0[L0.length - 1]) - y(L1[L1.length - 1])) > 16)) ponta(L0, "b"); ponta(L1, "a");
    const fio = s("line", { y1: 20, y2: y(0), class: "fio", visibility: "hidden" }), alvo = s("rect", { x: x0, y: 0, width: W - x0, height: H, class: "alvo", tabindex: 0, role: "slider", "aria-label": "Dia do mês", "aria-valuemin": 1, "aria-valuemax": fim }); let atual = Math.min(L1.length - 1, fim); sv.append(fio, alvo);
    const conta = () => [["Dia " + atual, ""], [L1[atual] == null ? "—" : String(L1[atual]), nome(mes), "a"], L0 && [String(L0[Math.min(atual, L0.length - 1)]), nome(ant), "b"]].filter(Boolean);
    const vai = (d) => { atual = Math.max(1, Math.min(fim, d)); fio.setAttribute("x1", x(atual)); fio.setAttribute("x2", x(atual)); fio.setAttribute("visibility", "visible"); alvo.setAttribute("aria-valuenow", atual); alvo.setAttribute("aria-valuetext", conta().map((c) => c.slice(0, 2).join(" ")).join(", ")); const r = sv.getBoundingClientRect(); balao(conta(), r.left + x(atual), r.top + 30); };
    const some = () => { fio.setAttribute("visibility", "hidden"); balao(null); };
    alvo.addEventListener("pointermove", (e) => vai(Math.round((e.clientX - sv.getBoundingClientRect().left - x0 - 8) / (W - x0 - 34) * (fim - 1)) + 1)); alvo.addEventListener("pointerleave", some); alvo.addEventListener("blur", some); alvo.addEventListener("focus", () => { if (alvo.matches(":focus-visible")) vai(atual); });
    alvo.addEventListener("keydown", (e) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); vai(atual + k); } }); g.replaceChildren(sv);
  }
}
const chave = (c, t) => el("span", "chave", el("i", c), t);
function painel(t, sub, ...x) { const extra = x[1]; return el("section", "panel", el("div", "panel-head", el("div", "", el("h2", "", t), sub ? el("p", "est-sub", sub) : null), extra), x[0], x[2]); }

// ---------- the little balloon ----------
let b0; function balao(l, x, y) {
  if (!b0) { b0 = el("div", "balao"); b0.setAttribute("role", "status"); document.body.append(b0); } b0.hidden = !l; if (!l) return;
  b0.replaceChildren(...l.map(([v, r, c]) => el("div", "", c ? el("i", c) : null, el("b", "", v), r ? el("span", "", r) : null))); const w = b0.offsetWidth, h = b0.offsetHeight; b0.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 14 + w > innerWidth ? x - w - 14 : x + 14)) + "px"; b0.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + "px";
}
function dica(e, f) { const m = () => { const r = e.getBoundingClientRect(); balao([f()], r.left + r.width / 2, r.top - 8); }; e.addEventListener("pointermove", (v) => balao([f()], v.clientX, v.clientY - 44)); e.addEventListener("pointerleave", () => balao(null)); e.addEventListener("focus", () => { if (e.matches(":focus-visible")) m(); }); e.addEventListener("blur", () => balao(null)); }
