// Using a model: the questions on one side, the document on the other, and the two downloads.
import { el, script, limpar, recado } from "./comum.js?v=7";
import { abrirModelo, salvar, mostrar, trocarCampos, folhasSoltas, usados } from "../../pdf/word/word.js?v=3";
import { TIPOS, escrito, problema, inicial, advogados } from "./campos.js?v=7";
import { gerarPdf } from "../../pdf/word/papel-pdf.js?v=3";
import { abrirPdf } from "./timbre.js?v=7";
export function baixar(blob, nome) { const a = el("a", { href: URL.createObjectURL(blob), download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

// A document kept as it came asks nothing. A PDF is kept as the PDF itself: it is only shown, never rebuilt.
export const ehPdf = (b) => String.fromCharCode(...b.subarray(0, 1024)).includes("%PDF-");
export const lerPdf = async (b) => (await abrirPdf(b.slice())).doc; // a copy: the reader takes the bytes for itself
export async function mostrarPdf(doc, host, so) { // draws only the pages near the screen: a long one would not fit in the memory of a phone
  const pgs = new Map(), larg = Math.min(1600, Math.round((host.clientWidth || 400) * Math.min(3, Math.max(1.5, devicePixelRatio || 1)))), solta = (c) => { c.width = c.height = 1; };
  const vigia = new IntersectionObserver((l) => l.forEach(({ target: c, isIntersecting: v }) => { const x = pgs.get(c); if (!host.isConnected) { vigia.disconnect(); doc.loadingTask.destroy().catch(() => {}); return; } if (x.v === v) return; x.v = v; if (x.t) x.t.cancel(); x.t = null; if (!v) return solta(c);
    const p = x.pg.getViewport({ scale: 1 }), t = x.pg.getViewport({ scale: larg / p.width }), novo = Object.assign(document.createElement("canvas"), { width: Math.round(t.width), height: Math.round(t.height) }); x.t = x.pg.render({ canvas: novo, viewport: t }); x.t.promise.then(() => { if (!x.v) return; c.width = novo.width; c.height = novo.height; c.getContext("2d").drawImage(novo, 0, 0); }, (e) => { if (e.name !== "RenderingCancelledException") console.error(e); }); }), { root: (innerWidth > 900 && host.closest(".rolo")) || host.closest(".ed-corpo"), rootMargin: "800px 0px" });
  for (let i = 1; i <= Math.min(so || Infinity, doc.numPages); i++) { const pg = await doc.getPage(i), v = pg.getViewport({ scale: 1 }), c = el("canvas.fl-pdf", { role: "img", ariaLabel: "Página " + i }); c.style.aspectRatio = v.width + " / " + v.height; solta(c); pgs.set(c, { pg, v: false }); host.append(c); vigia.observe(c); }
}

export function formulario(campos, valores, mudou) {
  const f = el("form.perguntas", { noValidate: true, onsubmit: (e) => e.preventDefault() }); f.erros = {};
  campos.forEach((c) => { const t = TIPOS[c.tipo], id = "p-" + c.id, er = el("span.erro", { hidden: true, id: id + "-e" }); let i;
    if (c.tipo === "opcoes" || c.tipo === "advogado") { i = el("select", el("option", { value: "" }, "Escolha"), c.tipo === "opcoes" ? (c.opcoes || []).map((x) => el("option", { value: x }, x)) : advogados().map(([v, n]) => el("option", { value: v }, n))); }
    else i = el(c.tipo === "endereco" ? "textarea" : "input", c.tipo === "endereco" ? { rows: 2 } : { type: c.tipo === "data" ? "date" : c.tipo === "email" ? "email" : "text", placeholder: t.dica || "", autocomplete: "off", ...(t.num ? { inputMode: c.tipo === "valor" ? "decimal" : "numeric" } : {}) });
    i.id = id; i.value = valores[c.id] || ""; i.setAttribute("aria-describedby", er.id); const ver = (tudo) => { const m = problema(c, valores[c.id]), x = m && (tudo || i.value.trim()) ? m : ""; er.textContent = x; er.hidden = !x; i.classList.toggle("invalido", !!x); return m; }; f.erros[c.id] = { ver, foco: () => i.focus() };
    i.addEventListener("input", () => { valores[c.id] = i.value; if (!er.hidden) ver(); mudou(); }); i.addEventListener("change", () => { valores[c.id] = i.value; if (["nome", "cpf", "cnpj", "telefone", "processo"].includes(c.tipo) && i.value.trim()) i.value = valores[c.id] = t.le(i.value, c); if (c.tipo === "valor" && !problema(c, i.value) && i.value) i.value = valores[c.id] = window.Logica.reais(window.Logica.lerValor(i.value)).replace("R$ ", ""); ver(); mudou(); });
    f.append(el("div.field", el("label", { htmlFor: id }, c.rotulo + (c.livre ? " (opcional)" : "")), i, c.tipo === "advogado" && !advogados().length && el("span.dica", "Ainda não tem ninguém cadastrado."), er)); });
  return f;
}

export async function usar(host, m, bytes, sair, vale = (x) => x) {
  const pdf = ehPdf(bytes) && vale(await lerPdf(bytes)), d = pdf ? null : vale(await abrirModelo(bytes, m.timbre)), pronto = !m.campos.length; if (d && [...usados(d).keys()].some((id) => !m.campos.some((c) => c.id === id))) throw Object.assign(new Error("mudando"), { code: "mudando" }); // somebody is saving it right now
  const valores = Object.fromEntries(m.campos.map((c) => [c.id, inicial(c)])), ver = el("div.papel"), msg = el("span.msg", { role: "status" }), acha = (id) => m.campos.find((c) => c.id === id);
  let espera, escreveu = false; const pintar = (ja) => { if (pdf) { mostrarPdf(pdf, ver).catch((e) => { console.error(e); msg.textContent = "Não consegui mostrar o documento, mas dá para baixar."; }); return; } clearTimeout(espera); espera = setTimeout(() => mostrar(d, ver, { valor: (id) => { const c = acha(id), v = escrito(c, valores[id]); return v ? { t: v, c: "campo" } : { t: c.livre ? "" : "[" + c.rotulo + "]", c: "falta" }; } }).catch(console.error), ja ? 0 : 120); }, f = formulario(m.campos, valores, () => { escreveu = true; msg.textContent = ""; pintar(); });
  async function gerar(tipo, b) {
    const ruim = m.campos.filter((c) => f.erros[c.id].ver(true)); if (ruim.length) { msg.textContent = ruim.length === 1 ? "Falta conferir: " + ruim[0].rotulo + "." : "Falta conferir " + ruim.length + " perguntas."; msg.classList.add("bad"); f.erros[ruim[0].id].foco(); return; }
    msg.classList.remove("bad"); msg.textContent = "Preparando…"; b.disabled = true;
    if (pdf || (pronto && tipo === "word" && (m.origem === "igual" || (m.timbre === "word" && m.origem !== "texto")))) { baixar(new Blob([bytes], { type: pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), (limpar(m.nome) || "documento") + (pdf ? ".pdf" : ".docx")); msg.textContent = "Baixado."; b.disabled = false; return; } // the very file that was sent
    try { const x = await abrirModelo(bytes, m.timbre); trocarCampos(x, (id, g) => { const c = acha(id), v = c ? escrito(c, valores[id]) : ""; return g ? v.toLocaleUpperCase("pt-BR") : v; }); const n = m.campos.find((c) => c.tipo === "nome"), nome = (limpar(m.nome) || "documento") + (n && valores[n.id] ? "-" + limpar(escrito(n, valores[n.id])) : "");
      if (tipo === "word") baixar(await salvar(x, "blob", m.nome), nome + ".docx"); else { await Promise.all([script("../../pdf/pdf-lib.min.js"), script("../../pdf/word/lib/fontkit.min.js")]); baixar(await folhasSoltas(x, (l) => gerarPdf(l, m.nome, window.Acesso.escritorio.nome)), nome + ".pdf"); } msg.textContent = "Baixado."; escreveu = false; } catch (e) { console.error(e); msg.textContent = "Não consegui gerar o arquivo. Tente de novo."; msg.classList.add("bad"); } b.disabled = false;
  }
  const volta = el("button.liso", { onclick: () => { if (escreveu && !volta.dataset.ok) { volta.dataset.ok = 1; volta.textContent = "Sair sem baixar?"; setTimeout(() => { delete volta.dataset.ok; volta.textContent = "Voltar"; }, 4000); return; } sair(); } }, "Voltar"); // one wrong tap would throw away all the answers
  host.replaceChildren(el("div.ed.uso", el("div.ed-topo", volta, el("h2", m.nome)), el("div.ed-corpo", pronto ? el("div.so-ver", ver) : el("div.lados", el("div.lado-a", f), el("div.rolo", ver))), el("div.ed-pe", msg, !pdf && el("button", { onclick: (e) => gerar("word", e.currentTarget) }, "Baixar Word"), el("button.primary", { onclick: (e) => gerar("pdf", e.currentTarget) }, "Baixar PDF")))); pintar(1); if (innerWidth > 900 && m.campos[0]) f.erros[m.campos[0].id].foco();
}
