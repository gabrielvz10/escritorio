// Small helpers the screens of this tool share.
export function el(tag, o, ...filhos) {
  const [t, ...cls] = tag.split("."), e = document.createElement(t); if (cls.length) e.className = cls.join(" ");
  if (o != null && (typeof o !== "object" || o instanceof Node || Array.isArray(o))) { filhos.unshift(o); o = null; }
  e.append(...filhos.flat().filter((f) => f != null && f !== false && f !== "")); for (const [k, v] of Object.entries(o || {})) if (k in e && k !== "list") e[k] = v; else e.setAttribute(k, v);
  if (t === "button" && !(o && o.type)) e.type = "button"; return e;
}
export const $ = (id) => document.getElementById(id);
const caixa = $("toast"); let tt; export function recado(m) { const t = caixa; (document.querySelector("dialog[open]") || document.body).append(t); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 4500); }
let seq = 0; export function campo(rotulo, entrada, dica) { entrada.id = entrada.id || "q" + ++seq; return el("div.field", el("label", { htmlFor: entrada.id }, rotulo), entrada, dica && el("span.hint", dica)); }
export function dialogo(cls) { const d = el("dialog." + cls); d.addEventListener("close", () => { if (d.contains(caixa)) document.body.append(caixa); d.remove(); }); document.body.append(d); return d; }
const feitos = {}; export const script = (src) => (feitos[src] = feitos[src] || new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { delete feitos[src]; no(new Error("Não carregou " + src)); }; document.head.append(s); }));
export function paraB64(u) { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
export const deB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
export const limpar = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w ]+/g, "").trim().replace(/ +/g, "-");
