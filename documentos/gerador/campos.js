// The questions a model asks: their kinds, how each answer is checked and written, and where in the document the words of the person are.
import { achar, naFolha } from "../../pdf/word/word.js?v=3";
const L = window.Logica;
const dg = (v) => String(v || "").replace(/\D/g, ""), limpa = (v) => String(v || "").replace(/[\s\p{Cc}⟦⟧]+/gu, " ").trim(); // text copied from a PDF brings signs that nobody sees and that Word refuses
const letrasCnpj = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), cnpjCerto = (v) => /^[A-Z0-9]{12}\d{2}$/.test(letrasCnpj(v)); // since 2026 a new CNPJ may have letters
const cnpj = (v) => letrasCnpj(v).replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5"), fone = (v) => (/^55\d{10,11}$/.test(dg(v)) ? dg(v).slice(2) : dg(v)), proc = (v) => (dg(v).length === 20 ? dg(v).replace(/^(\d{7})(\d{2})(\d{4})(\d)(\d{2})(\d{4})$/, "$1-$2.$3.$4.$5.$6") : limpa(v));
const nomeBonito = (v) => { const t = limpa(v); return t === t.toLocaleLowerCase("pt-BR") ? t.replace(/\p{L}+/gu, (p) => (/^(d[aeo]s?|e)$/.test(p) ? p : p[0].toLocaleUpperCase("pt-BR") + p.slice(1))) : t; }; // typed all in small letters
const oab = (a) => a.nome + ", OAB/" + a.uf + " " + a.num;
// nome: in the list; p: suggested question; ex: made-up answer for the test; le: from what was typed to what goes in the document; ok: what is wrong with it
export const TIPOS = {
  nome: { nome: "Nome", p: "Nome do cliente", ex: "Maria Carambelo", le: nomeBonito },
  cpf: { nome: "CPF", p: "CPF do cliente", ex: "999.999.999-99", dica: "000.000.000-00", num: 1, le: (v) => (dg(v).length === 11 ? L.formatarCpf(v) : limpa(v)), ok: (v) => (L.cpfValido(v) ? "" : "Confira o CPF: falta ou sobra algum número.") },
  cnpj: { nome: "CNPJ", p: "CNPJ da empresa", ex: "99.999.999/9999-99", dica: "00.000.000/0000-00", le: (v) => (cnpjCerto(v) ? cnpj(v) : limpa(v)), ok: (v) => (cnpjCerto(v) ? "" : "Confira o CNPJ: ele tem 14 números ou letras.") },
  rg: { nome: "RG", p: "RG do cliente", ex: "9.999.999", le: limpa },
  telefone: { nome: "Telefone", p: "Telefone do cliente", ex: "(27) 90000-0000", dica: "(27) 99999-9999", num: 1, le: (v) => L.formatarTelefone([10, 11].includes(fone(v).length) ? fone(v) : v), ok: (v) => ([10, 11].includes(fone(v).length) ? "" : "Escreva o telefone com DDD.") },
  email: { nome: "E-mail", p: "E-mail do cliente", ex: "maria@exemplo.com", le: limpa, ok: (v) => (/^\S+@\S+\.\S+$/.test(v.trim()) ? "" : "Confira o e-mail.") },
  endereco: { nome: "Endereço", p: "Endereço do cliente", ex: "Rua de Exemplo, 100, Centro, Vitória/ES", le: (v) => limpa(String(v || "").trim().replace(/([,;.])?[ \t]*[\r\n]+\s*/g, (m, s) => (s || ",") + " ")) },
  processo: { nome: "Nº do processo", p: "Número do processo", ex: "0000000-00.2026.8.08.0000", dica: "0000000-00.0000.0.00.0000", num: 1, le: proc, ok: (v) => (dg(v).length === 20 ? "" : "O número do processo tem 20 números.") },
  valor: { nome: "Valor em dinheiro", p: "Valor dos honorários", ex: "3.500,00", dica: "0,00", num: 1, extenso: true, le: (v, c) => { const n = L.lerValor(v); return isNaN(n) || n >= 1e12 ? "" : c.extenso === false ? L.reais(n) : L.reaisCompleto(n); }, ok: (v) => (isNaN(L.lerValor(v)) ? "Escreva o valor. Exemplo: 1.500,00" : L.lerValor(v) >= 1e12 ? "Esse valor é alto demais. Confira." : "") },
  data: { nome: "Data", p: "Data do documento", ex: "", le: (v, c) => (/^\d{4}-/.test(v) ? (c.extenso ? L.dataExtenso(v) : L.dataCurta(v)) : ""), ok: (v) => (/^(19|20|21)\d\d-\d\d-\d\d$/.test(v) ? "" : "Confira o ano: ele tem 4 números.") },
  opcoes: { nome: "Escolher uma opção", p: "Estado civil", ex: "", le: limpa },
  advogado: { nome: "Quem assina (OAB)", p: "Quem assina", ex: "", le: (v) => { const a = (window.Acesso.escritorio.advogados || [])[Number(v)]; return v === "" || !a ? "" : oab(a); } },
  texto: { nome: "Outro texto", p: "", ex: "Texto de exemplo", le: limpa },
};
export const advogados = () => (window.Acesso.escritorio.advogados || []).map((a, i) => [String(i), oab(a)]);
export const escrito = (c, v) => (v == null || v === "" ? "" : TIPOS[c.tipo].le(v, c));
export const problema = (c, v) => { if (!String(v || "").trim()) return c.livre ? "" : "Falta preencher."; const f = TIPOS[c.tipo].ok; return f ? f(v) : ""; };
export const hoje = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const DO_DIA = (r) => /^data$|documento|assinatura|emiss|hoje/i.test(r.trim()) && !/nasc|venc|pag/i.test(r); // only the date of the document itself starts as today: a birth date or a due date would go out wrong without anybody noticing
export const inicial = (c) => (c.tipo === "data" ? (DO_DIA(c.rotulo) ? hoje() : "") : c.tipo === "advogado" && advogados().length === 1 ? "0" : "");
export const exemplo = (c, n = 0) => (c.tipo === "nome" && n > 0 ? ["João Trovalengo", "Carlos Gurupelo", "Ana Pitutelo"][(n - 1) % 3] : (c.tipo === "data" ? hoje() : c.tipo === "opcoes" ? (c.opcoes || [])[0] || "" : c.tipo === "advogado" ? (advogados().length ? "0" : "") : TIPOS[c.tipo].ex));

const MES = "janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const CARA = [["processo", /\b\d{7}-?\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}\b/g], ["cnpj", /\b[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}\b/g], ["cpf", /\b\d{3}\.\d{3}\.\d{3}[-\/. ]\d{2}\b|\b\d{9}-\d{2}\b|\b\d{11}\b/g], ["email", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g], ["valor", /R\$\s?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?(?:\s*\([^)]*(?:real|reais|centavos)[^)]*\))?/gi], ["telefone", /(?:\+55\s?)?(?:\(\d{2}\)\s?(?:9\s?)?\d{4}[-. ]?\d{4}|\b\d{2}\s9\s?\d{4}[-. ]?\d{4})\b/g], ["data", new RegExp("\\b\\d{1,2}º? de (?:" + MES + ") de \\d{4}|\\b\\d{1,2}([/.])\\d{1,2}\\1\\d{4}\\b", "gi")]];
export const pareceCom = (s) => { const t = s.trim(); for (const [k, r] of CARA) { const m = t.match(new RegExp(r.source, r.flags.replace("g", ""))); if (m && m[0].length >= t.length - 2 && !(k === "cpf" && /^\d{11}$/.test(t) && !L.cpfValido(t))) return k; } if (/^(rua|av\.?|avenida|travessa|rodovia|praça)\s/i.test(t)) return "endereco"; if (/^(solteir|casad|divorciad|viúv)/i.test(t)) return "opcoes"; if (/^(\p{Lu}[\p{L}'.]*)(\s+(d[aeo]s?|e|\p{Lu}[\p{L}'.]*))+$/u.test(t)) return "nome"; return "texto"; };
// "CPF: ________": a gap to be filled. What comes before it tells what goes there. Every gap looks the same, so each one is marked alone.
export const lacuna = (s) => /^(?:R\$\s?)?[xX_.…\-/()\s]{3,}$/.test(s);
export const daLacuna = (antes, s) => { const r = antes.split(/[_,;⟧]/).pop().trim(), tipo = /^R\$/.test(s) ? "valor" : tipoDoRotulo(r); return { tipo, rotulo: TIPOS[tipo].p || (/:$/.test(r) && r.length < 60 ? r.slice(0, -1).trim() : "") }; };
export const extensoDe = (tipo, s) => (tipo === "valor" ? !s || /\(/.test(s) : tipo === "data" ? /[a-zç]{4}/i.test(s || "") : undefined);
export const tipoDoRotulo = (r) => { const s = r.toLocaleLowerCase("pt-BR"); return /\bcpf\b/.test(s) ? "cpf" : /cnpj/.test(s) ? "cnpj" : /\brg\b/.test(s) ? "rg" : /telefone|celular|whats/.test(s) ? "telefone" : /e-?mail/.test(s) ? "email" : /endere/.test(s) ? "endereco" : /processo/.test(s) ? "processo" : /valor|honor|preço/.test(s) ? "valor" : /^data|\bdata\b|vencimento/.test(s) ? "data" : /\boab\b|assina|advogad/.test(s) && !/\bnome\b/.test(s) ? "texto" : /nome|cliente|contratante|outorgante/.test(s) ? "nome" : "texto"; };

// Every place where these words are. Money is taken whole: who writes "5.000" means "R$ 5.000,00 (cinco mil reais)", never the end of "15.000" nor the start of "5.000.000".
const DINHEIRO = /R\$\s?\d[\d.]*(?:,\d{2})?(?:\s*\([^)]*(?:real|reais|centavos?)[^)]*\))?|\d[\d.]*(?:,\d{2})?\s*\([^)]*(?:real|reais|centavos?)[^)]*\)/gi;
export function lugares(d, texto) {
  if (lacuna(texto)) return []; const out = [];
  for (const { o, de, ate } of achar(d, texto)) { const s = o.texto, x = { o, de, ate, texto: s.slice(de, ate), escondido: !naFolha(d, o.parte) };
    if (/^(?:R\$\s?)?\d[\d.]*(?:,\d{2})?(?:\s*\(.*\))?$/i.test(x.texto)) for (const m of s.matchAll(DINHEIRO)) { let t = m[0]; if (/[.]$/.test(t)) t = t.slice(0, -1); const n = m.index + t.search(/\d/), f = de + x.texto.search(/\d/); if (de >= m.index && ate <= m.index + t.length && f === n && /^(?:,\d{2})?(?:\s*\(.*)?$/.test(s.slice(ate, m.index + t.length))) Object.assign(x, { de: m.index, ate: m.index + t.length, texto: t, dinheiro: true }); }
    if (!x.dinheiro && ((/^\d/.test(x.texto) && /\d[.,\/-]$/.test(s.slice(0, x.de))) || (/\d$/.test(x.texto) && /^[.,\/-]\d/.test(s.slice(x.ate))))) continue; // a piece of a longer number
    out.push(x); }
  return out;
}
// What kind of answer it is, from the name the person gave and the words that are there today. In doubt, any text is accepted.
// The list of who signs is never guessed: a document may name a lawyer from outside. It is there for who picks it in "Mudar".
export function tipoDe(nome, l, antes) {
  const n = tipoDoRotulo(nome), t = l[0].texto; if (/extenso|\bcidade\b|\blocal\b/i.test(nome)) return "texto";
  if (lacuna(t)) { const v = n === "texto" ? daLacuna(antes, t).tipo : n; return v === "nome" && !/\bnome\b/i.test(nome) ? "texto" : v; }
  if (l.every((x) => x.dinheiro)) return "valor"; const p = pareceCom(t); if (n === "rg") return "rg"; if (["cpf", "cnpj", "email", "telefone", "data", "processo"].includes(p)) return p;
  return n === "endereco" || p === "endereco" ? "endereco" : p === "nome" || /\bnome\b/i.test(nome) ? "nome" : "texto";
}
