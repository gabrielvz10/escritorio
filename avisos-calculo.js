// Which Telegram notices go out, when, and to whom. The page and the robot on the server use this same math.
// Everything is counted in Brasília time (-03:00), wherever it runs.
export const diaDe = (d) => new Date(d.getTime() - 108e5).toISOString().slice(0, 10);
export const horaDe = (d) => new Date(d.getTime() - 108e5).toISOString().slice(11, 16);
export const somaDias = (dia, n) => new Date(Date.parse(dia + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const dataBr = (dia) => (dia || "").split("-").reverse().join("/");
export const PADRAO = { hora: "08:00", prazos: { ligado: true, dias: [3, 1, 0], atraso: true, para: "quem" }, custodias: { ligado: true, vespera: true, min: [60] }, cobrancas: { ligado: true, dias: [0], atraso: true } };
export const ajuste = (a) => ({ hora: (a && a.hora) || PADRAO.hora, ...Object.fromEntries(["prazos", "custodias", "cobrancas"].map((k) => [k, { ...PADRAO[k], ...((a && a[k]) || {}) }])) });
export const podeVer = (p, f) => p.papel === "dono" || Number((p.pode || {})[f] || 0) > 0;
export const tempo = (m) => (m < 60 ? m + " minutos" : m === 60 ? "1 hora" : m / 60 + " horas");
const real = (v) => "R$ " + Number(v || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const junto = (d, h) => new Date(d + "T" + h + ":00-03:00");
const falta = (k) => (k === 0 ? "hoje" : k === 1 ? "amanhã" : "em " + k + " dias");

// equipe: who is on the team; cobrancas: [{ email, itens }], each person is only told about their own charges
export function calcular({ prazos = [], custodias = [], cobrancas = [], cfg, equipe, agora = new Date() }) {
  const c = ajuste(cfg), hj = diaDe(agora), am = somaDias(hj, 1), saida = [], todos = (f) => equipe.filter((p) => podeVer(p, f)).map((p) => p.email);
  const por = (id, quando, tipo, titulo, linhas, para, naHora) => saida.push({ id: id + "@" + quando.getTime(), quando, tipo, titulo, linhas: linhas.filter(Boolean), para, naHora: !!naHora });
  if (c.prazos.ligado) for (const p of prazos) {
    if (!p.dia || p.cumprido) continue;
    const quem = c.prazos.para === "quem" && p.responsavel ? equipe.filter((x) => x.curto === p.responsavel && podeVer(x, "prazos")).map((x) => x.email) : [], para = quem.length ? quem : todos("prazos");
    const l = [p.titulo, p.cliente, "Último dia: " + dataBr(p.dia), p.responsavel && "Quem vai fazer: " + p.responsavel];
    for (const k of c.prazos.dias) por("p" + p.id, junto(somaDias(p.dia, -k), c.hora), "prazos", "Prazo vence " + falta(k), l, para);
    if (c.prazos.atraso && p.dia < hj) for (const d of [hj, am]) por("a" + p.id, junto(d, c.hora), "prazos", "Prazo atrasado", l, para);
  }
  if (c.custodias.ligado) for (const x of custodias) {
    if (!x.audienciaMarcada || !x.dataAudiencia || x.resultado || x.saiuManifestacao) continue;
    const h = x.horaAudiencia, para = todos("custodias"), l = [x.autuado, x.forum, dataBr(x.dataAudiencia) + (h ? " às " + h : "")];
    if (c.custodias.vespera) por("c" + x.id, junto(somaDias(x.dataAudiencia, -1), c.hora), "custodias", "Custódia amanhã" + (h ? " às " + h : ""), l, para);
    if (h) for (const m of c.custodias.min) por("c" + x.id, new Date(junto(x.dataAudiencia, h).getTime() - m * 6e4), "custodias", "Custódia em " + tempo(m), l, para, true);
  }
  if (c.cobrancas.ligado) for (const { email, itens } of cobrancas) {
    if (!equipe.some((p) => p.email === email && podeVer(p, "cobrancas"))) continue;
    for (const v of itens || []) {
      if (v.paga || !v.venc) continue;
      const l = [v.cliente, v.parcela + ": " + real(v.valor), "Vencimento: " + dataBr(v.venc)], id = "v" + email + v.cliente + v.parcela + v.venc;
      for (const k of c.cobrancas.dias) por(id, junto(somaDias(v.venc, -k), c.hora), "cobrancas", "Cobrança vence " + falta(k), l, [email]);
      if (c.cobrancas.atraso && v.venc < hj) por(id, junto(somaDias(v.venc, 1), c.hora), "cobrancas", "Cobrança atrasada", l, [email]);
    }
  }
  return saida.filter((a) => a.para.length && !isNaN(a.quando)).sort((a, b) => a.quando - b.quando);
}
