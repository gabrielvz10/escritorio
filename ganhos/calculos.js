// Numbers for each day and month. Pure functions so they can be checked outside the browser.
//
// A day is stored as:
//   { dia: "2026-12-03", origem: "app" | "planilha",
//     audiencias, soltos, processos, hcs,                // counts (app days)
//     recebimentos: [{ tipo: "custodia"|"processo"|"hc"|"outro", valor }],
//     comissoes,                                         // R$ received as partner commissions
//     // days imported from the old spreadsheet keep its own totals:
//     procHc, pagamentos, inadimplentes, totalPlanilha }
(function (global) {
  const TIPOS = [
    { id: "custodia", nome: "Custódia" },
    { id: "processo", nome: "Processo" },
    { id: "hc", nome: "Habeas corpus" },
    { id: "outro", nome: "Outro" },
  ];
  const n = (v) => Number(v) || 0;
  const r2 = (v) => Math.round(v * 100) / 100;

  function resumoDia(d) {
    const planilha = d.origem === "planilha";
    const recs = Array.isArray(d.recebimentos) ? d.recebimentos : [];
    const comissoes = n(d.comissoes);
    const recebidoCasos = planilha ? r2(n(d.totalPlanilha) - comissoes) : r2(recs.reduce((s, x) => s + n(x.valor), 0));
    const total = r2(recebidoCasos + comissoes);
    const porTipo = { custodia: 0, processo: 0, hc: 0, outro: 0, semTipo: 0 };
    if (planilha) porTipo.semTipo = recebidoCasos;
    else recs.forEach((x) => { porTipo[TIPOS.some((t) => t.id === x.tipo) ? x.tipo : "outro"] += n(x.valor); });
    const audiencias = n(d.audiencias), soltos = n(d.soltos);
    const pagamentosCustodia = planilha ? n(d.pagamentos) : recs.filter((x) => x.tipo === "custodia").length;
    return {
      dia: d.dia, planilha,
      total, proprio: recebidoCasos, comissoes, porTipo,
      audiencias, soltos, presos: Math.max(0, audiencias - soltos),
      processos: planilha ? 0 : n(d.processos), hcs: planilha ? 0 : n(d.hcs), procHc: planilha ? n(d.procHc) : n(d.processos) + n(d.hcs),
      pagamentos: planilha ? n(d.pagamentos) : recs.length,
      // released clients who did not pay the custody fee
      inadimplentes: planilha ? n(d.inadimplentes) : Math.max(0, soltos - pagamentosCustodia),
    };
  }

  function somar(resumos) {
    const z = { total: 0, proprio: 0, comissoes: 0, audiencias: 0, soltos: 0, presos: 0, processos: 0, hcs: 0, procHc: 0, pagamentos: 0, inadimplentes: 0,
      porTipo: { custodia: 0, processo: 0, hc: 0, outro: 0, semTipo: 0 }, dias: 0, diasComGanho: 0 };
    resumos.forEach((x) => {
      ["total", "proprio", "comissoes", "audiencias", "soltos", "presos", "processos", "hcs", "procHc", "pagamentos", "inadimplentes"].forEach((k) => (z[k] += x[k]));
      Object.keys(z.porTipo).forEach((k) => (z.porTipo[k] += x.porTipo[k]));
      z.dias++; if (x.total > 0) z.diasComGanho++;
    });
    ["total", "proprio", "comissoes"].forEach((k) => (z[k] = r2(z[k])));
    Object.keys(z.porTipo).forEach((k) => (z.porTipo[k] = r2(z.porTipo[k])));
    return z;
  }

  // { "2026-11": totals, ... } in date order
  function porMes(dias) {
    const grupos = {};
    dias.forEach((d) => { const k = d.dia.slice(0, 7); (grupos[k] = grupos[k] || []).push(resumoDia(d)); });
    const out = {};
    Object.keys(grupos).sort().forEach((k) => (out[k] = somar(grupos[k])));
    return out;
  }

  // Percent change; null when there is nothing to compare with.
  const variacao = (atual, anterior) => (anterior > 0 ? (atual - anterior) / anterior : null);

  global.Calculos = { TIPOS, resumoDia, somar, porMes, variacao };
})(typeof window !== "undefined" ? window : globalThis);
