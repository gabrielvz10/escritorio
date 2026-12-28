// Shared rules for filling the models: money and dates in words, CPF/phone formats, payment sentence.
// Pure functions (no page access) so they can be tested outside the browser.
(function (global) {
  const UNID = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  const CEM = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  // 0..999
  function ate999(n) {
    if (n === 0) return "";
    if (n === 100) return "cem";
    const c = Math.floor(n / 100), r = n % 100, partes = [];
    if (c) partes.push(CEM[c]);
    if (r) {
      if (r < 20) partes.push(UNID[r]);
      else { const d = Math.floor(r / 10), u = r % 10; partes.push(u ? DEZ[d] + " e " + UNID[u] : DEZ[d]); }
    }
    return partes.join(" e ");
  }

  // Whole numbers in words (feminine not needed: used for reais, parcelas, dias).
  function numeroExtenso(n) {
    n = Math.floor(Math.abs(n));
    if (n === 0) return "zero";
    const grupos = [];
    while (n > 0) { grupos.push(n % 1000); n = Math.floor(n / 1000); }
    const nomes = [["", ""], ["mil", "mil"], ["milhão", "milhões"], ["bilhão", "bilhões"]];
    const partes = [];
    for (let i = grupos.length - 1; i >= 0; i--) {
      const g = grupos[i];
      if (!g) continue;
      let t;
      if (i === 1) t = g === 1 ? "mil" : ate999(g) + " mil";
      else if (i >= 2) t = ate999(g) + " " + (g === 1 ? nomes[i][0] : nomes[i][1]);
      else t = ate999(g);
      partes.push({ t, g, i });
    }
    // Joining rule: "e" before the last group when it is < 100 or a round hundred.
    let out = "";
    partes.forEach((p, k) => {
      if (k === 0) { out = p.t; return; }
      const ultimo = k === partes.length - 1;
      const usaE = ultimo && (p.g < 100 || p.g % 100 === 0);
      out += (usaE ? " e " : " ") + p.t;
    });
    // "um milhão de reais" handled by caller; "mil" never takes "um".
    return out;
  }

  function reaisExtenso(valor) {
    const centavosTot = Math.round(Number(valor) * 100);
    const reais = Math.floor(centavosTot / 100), cent = centavosTot % 100;
    const partes = [];
    if (reais) {
      let r = numeroExtenso(reais);
      const redondoMilhao = reais >= 1000000 && reais % 1000000 === 0;
      partes.push(r + (redondoMilhao ? " de" : "") + (reais === 1 ? " real" : " reais"));
    }
    if (cent) partes.push(numeroExtenso(cent) + (cent === 1 ? " centavo" : " centavos"));
    return partes.join(" e ") || "zero reais";
  }

  const fmtNum = (v) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const reais = (v) => "R$ " + fmtNum(v);
  const reaisCompleto = (v) => reais(v) + " (" + reaisExtenso(v) + ")";

  function lerValor(txt) {
    let t = String(txt || "").replace(/[R$\s]/g, "");
    if (!t) return NaN;
    if (t.includes(",")) t = /^[\d.]*,\d{0,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : "?";
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
    const n = Number(t);
    return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : NaN;
  }

  const pad = (n) => String(n).padStart(2, "0");
  const dataCurta = (iso) => { const [y, m, d] = iso.split("-"); return d + "/" + m + "/" + y; };
  const dataExtenso = (iso) => { const [y, m, d] = iso.split("-").map(Number); return pad(d) + " de " + MESES[m - 1] + " de " + y; };
  function somaMeses(iso, k) {
    const [y, m, d] = iso.split("-").map(Number);
    const tot = (m - 1) + k, ny = y + Math.floor(tot / 12), nm = ((tot % 12) + 12) % 12;
    const ult = new Date(ny, nm + 1, 0).getDate();
    return ny + "-" + pad(nm + 1) + "-" + pad(Math.min(d, ult));
  }

  function soDigitos(t) { return String(t || "").replace(/\D/g, ""); }
  function cpfValido(cpf) {
    const c = soDigitos(cpf);
    if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
    const dv = (len) => { let s = 0; for (let i = 0; i < len; i++) s += Number(c[i]) * (len + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
    return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
  }
  function formatarCpf(cpf) {
    const c = soDigitos(cpf).slice(0, 11);
    return c.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  }
  function formatarTelefone(t) {
    const c = soDigitos(t).replace(/^55(?=\d{10,11}$)/, ""); // copied from WhatsApp, with the +55
    if (c.length === 11) return "(" + c.slice(0, 2) + ") " + c.slice(2, 7) + "-" + c.slice(7);
    if (c.length === 10) return "(" + c.slice(0, 2) + ") " + c.slice(2, 6) + "-" + c.slice(6);
    return String(t || "").trim();
  }

  // Payment sentence. p = { forma: "avista"|"parcelado"|"entrada"|"livre", valor, dataPagamento, parcelas, primeiroVencimento, entrada, dataEntrada, texto }
  function frasePagamento(p) {
    const total = reaisCompleto(p.valor);
    if (p.forma === "livre") return String(p.texto || "").trim();
    if (p.forma === "exito") return "O valor de " + total + " será devido somente em caso de êxito na obtenção da quebra da fiança por meio de Habeas Corpus (HC), devendo o pagamento ser realizado integralmente após a obtenção do resultado favorável.";
    if (p.forma === "avista" && p.direto) return "O valor de " + total + " será pago no dia " + dataCurta(p.dataPagamento) + ".";
    if (p.forma === "avista") return "O valor total é de " + total + ", com pagamento previsto para o dia " + dataCurta(p.dataPagamento) + ".";
    const n = Number(p.parcelas), feminino = numeroExtenso(n).replace(/\bum$/, "uma").replace(/\bdois$/, "duas"); // "duas parcelas"
    const emParcelas = (cada) => (n === 1 ? "1 (uma) parcela de " + reaisCompleto(cada) + ", com vencimento em " + dataCurta(p.primeiroVencimento) + "." : n + " (" + feminino + ") parcelas mensais e sucessivas de " + reaisCompleto(cada) + " cada, " + vence + ".");
    const diaVenc = Number(p.primeiroVencimento.split("-")[2]);
    const vence = "com vencimento todo dia " + pad(diaVenc) + " (" + numeroExtenso(diaVenc) + ") de cada mês, iniciando-se em " + dataCurta(p.primeiroVencimento) + " e continuando nos meses subsequentes";
    if (p.forma === "parcelado") {
      const parcela = Math.round((p.valor / n) * 100) / 100;
      return "O valor total é de " + total + ", a ser pago em " + emParcelas(parcela);
    }
    // entrada + parcelas
    const resto = Math.round((p.valor - p.entrada) * 100) / 100;
    const parcela = Math.round((resto / n) * 100) / 100;
    return "O valor total é de " + total + ", sendo " + reaisCompleto(p.entrada) + " de entrada, com pagamento previsto para o dia " + dataCurta(p.dataEntrada) + ", e o restante em " + emParcelas(parcela);
  }

  // "A", "A e B", "A, B e C"
  function listaNomes(nomes) {
    const l = nomes.map((s) => s.trim()).filter(Boolean);
    return l.map((nome, i) => ({ nome, sep: i === l.length - 1 ? "" : i === l.length - 2 ? " e " : ", " }));
  }

  // Gender agreement. g = "m" or "f". Prefix c = contratante, u = custodiado, a = autuado (procuração).
  function concordancia(gc, gu, ga) {
    const M = (g, m, f) => (g === "f" ? f : m);
    return {
      c_inscrito: M(gc, "inscrito", "inscrita"), c_domiciliado: M(gc, "domiciliado", "domiciliada"),
      C_O: M(gc, "O", "A"), c_o: M(gc, "o", "a"), c_do: M(gc, "do", "da"), C_DO: M(gc, "DO", "DA"),
      c_ao: M(gc, "ao", "à"), c_assinado: M(gc, "assinado", "assinada"),
      u_do: M(gu, "do", "da"), U_DO: M(gu, "DO", "DA"), u_sr: M(gu, "Sr.", "Sra."),
      u_custodiado: M(gu, "custodiado", "custodiada"), U_Custodiado: M(gu, "Custodiado", "Custodiada"),
      a_o: M(ga, "o", "a"), a_autor: M(ga, "autor", "autora"), a_reclamado: M(ga, "reclamado", "reclamada"),
    };
  }

  global.Logica = { concordancia, numeroExtenso, reaisExtenso, reais, reaisCompleto, lerValor, dataCurta, dataExtenso, somaMeses, cpfValido, formatarCpf, formatarTelefone, soDigitos, frasePagamento, listaNomes, MESES };
})(typeof window !== "undefined" ? window : globalThis);
