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
const UFS = {AC:"Acre",AL:"Alagoas",AP:"Amapá",AM:"Amazonas",BA:"Bahia",CE:"Ceará",DF:"Distrito Federal",ES:"Espírito Santo",GO:"Goiás",MA:"Maranhão",MT:"Mato Grosso",MS:"Mato Grosso do Sul",MG:"Minas Gerais",PA:"Pará",PB:"Paraíba",PR:"Paraná",PE:"Pernambuco",PI:"Piauí",RJ:"Rio de Janeiro",RN:"Rio Grande do Norte",RS:"Rio Grande do Sul",RO:"Rondônia",RR:"Roraima",SC:"Santa Catarina",SP:"São Paulo",SE:"Sergipe",TO:"Tocantins"};
const falta = (k) => (k === 0 ? "hoje" : k === 1 ? "amanhã" : "em " + k + " dias");

// equipe: who is on the team, each with their own choices in p.avisos (whoever never chose uses cfg, the office's first setting)
// cobrancas: [{ email, itens }], each person is only told about their own charges
export function calcular({ prazos = [], custodias = [], cobrancas = [], cfg, equipe, agora = new Date() }) {
  const hj = diaDe(agora), am = somaDias(hj, 1), saida = new Map();
  for (const eu of equipe) {
    const c = ajuste(eu.avisos || cfg);
    const por = (id, quando, tipo, titulo, quem, linhas, naHora) => {
      const k = id + "@" + quando.getTime(), ja = saida.get(k); if (ja) { ja.para.push(eu.email); return; }
      if (!isNaN(quando)) saida.set(k, { id: k, quando, tipo, titulo, quem, linhas: linhas.filter(Boolean), para: [eu.email], naHora: !!naHora });
    };
    if (c.prazos.ligado && podeVer(eu, "prazos")) for (const p of prazos) {
      if (!p.dia || p.cumprido) continue;
      // "only mine" still tells everyone when nobody who can be told is in charge, so no deadline goes silent
      const tem = p.responsavel && equipe.some((x) => x.curto === p.responsavel && podeVer(x, "prazos")); if (c.prazos.para === "quem" && tem && p.responsavel !== eu.curto) continue;
      const l = [p.titulo, p.cliente, "Último dia: " + dataBr(p.dia), p.responsavel && "Quem vai fazer: " + p.responsavel];
      for (const k of c.prazos.dias) por("p" + p.id, junto(somaDias(p.dia, -k), c.hora), "prazos", "Prazo vence " + falta(k), p.titulo, l);
      if (c.prazos.atraso && p.dia < hj) for (const d of [hj, am]) por("a" + p.id, junto(d, c.hora), "prazos", "Prazo atrasado", p.titulo, l);
    }
    if (c.custodias.ligado && podeVer(eu, "custodias")) for (const x of custodias) {
      if (!x.audienciaMarcada || !x.dataAudiencia || x.resultado || x.saiuManifestacao) continue;
      const h = x.horaAudiencia, l = ["Estado: " + (UFS[x.estado] || "não informado"), "Custodiado: " + x.autuado, "Dia: " + dataBr(x.dataAudiencia) + (h ? " às " + h : "")];
      if (c.custodias.vespera) por("c" + x.id, junto(somaDias(x.dataAudiencia, -1), c.hora), "custodias", "Terá uma custódia amanhã" + (h ? " às " + h : ""), x.autuado, l);
      if (h) for (const m of c.custodias.min) por("c" + x.id, new Date(junto(x.dataAudiencia, h).getTime() - m * 6e4), "custodias", "Terá uma custódia em " + tempo(m), x.autuado, l, true);
    }
    if (c.cobrancas.ligado && podeVer(eu, "cobrancas")) for (const { email, itens } of cobrancas) if (email === eu.email) for (const v of itens || []) {
      if (v.paga || !v.venc) continue;
      const l = [v.cliente, v.parcela + ": " + real(v.valor), "Vencimento: " + dataBr(v.venc)], id = "v" + email + v.cliente + v.parcela + v.venc;
      for (const k of c.cobrancas.dias) por(id, junto(somaDias(v.venc, -k), c.hora), "cobrancas", "Cobrança vence " + falta(k), v.cliente, l);
      if (c.cobrancas.atraso && v.venc < hj) for (const d of [hj, am]) por(id, junto(d, c.hora), "cobrancas", "Cobrança atrasada", v.cliente, l);
    }
  }
  return [...saida.values()].sort((a, b) => a.quando - b.quando);
}
