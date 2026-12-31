// Letterheads: a ready sheet sent by the office, or one put together here with its logo.
import { el, campo, dialogo, recado } from "./comum.js?v=5";
import { aplicarTimbre, abrir, deTexto, mostrar } from "../../pdf/word/word.js?v=3";
const LINHAS = "Exemplo de documento\n\n" + Array(5).fill("Este texto serve só para você ver como o documento fica com o timbre. Aqui entra o conteúdo do contrato, da procuração ou do recibo que o escritório for usar.").join("\n");
export async function amostra(host, t) { const d = await abrir(await deTexto(LINHAS)); await aplicarTimbre(d, t); await mostrar(d, host); }
const lerArquivo = (f, como) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r[como](f); });
const imagem = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("imagem")); i.src = src; });
export async function abrirPdf(data) { const pdf = await import("./lib/pdf/pdf.min.mjs"), pasta = new URL("./lib/pdf/", import.meta.url).href; pdf.GlobalWorkerOptions.workerSrc = pasta + "pdf.worker.min.mjs"; return { pdf, doc: await pdf.getDocument({ isEvalSupported: false, enableXfa: false, fontExtraProperties: true, wasmUrl: pasta, data }).promise }; }
export const tela = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });

// A photo weighs much more than a drawing, and the database refuses more than 1 MB: the heavy ones lose a little quality, not the place.
const menor = (c, k) => { const m = tela(c.width * k, c.height * k); m.getContext("2d").drawImage(c, 0, 0, m.width, m.height); return m; };
export function leve(c) { for (const k of [1, .75, .5]) { const m = k === 1 ? c : menor(c, k); for (const q of [.9, .8, .65, .5]) { const s = m.toDataURL("image/jpeg", q); if (s.length < 850000) return s; } } return menor(c, .4).toDataURL("image/jpeg", .4); }
function logoLeve(c) {
  const s = c.toDataURL("image/png"); if (s.length < 600000) return s; const p = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let opaca = true; for (let i = 3; i < p.length && opaca; i += 4) opaca = p[i] > 250;
  if (opaca) return leve(c); for (const k of [.75, .55, .4]) { const m = menor(c, k).toDataURL("image/png"); if (m.length < 600000) return m; } return menor(c, .3).toDataURL("image/png");
}
async function lerFolha(f) { // PDF (first page), PNG or JPG -> an A4 picture, light enough to keep
  let fonte;
  if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) { const { doc } = await abrirPdf(await lerArquivo(f, "readAsArrayBuffer")), pg = await doc.getPage(1), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 1654 / v0.width }); fonte = tela(v.width, v.height); await pg.render({ canvas: fonte, viewport: v }).promise; }
  else fonte = await imagem(await lerArquivo(f, "readAsDataURL"));
  const w = fonte.naturalWidth || fonte.width, h = fonte.naturalHeight || fonte.height, c = tela(1654, 2339), g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(fonte, 0, 0, c.width, c.height);
  return { img: leve(c), torta: Math.abs(h / w - 1.414) > .09, ...vazio(c) };
}
function vazio(c) { // where the letterhead ends and the empty middle begins; a pale watermark does not count
  const w = 300, h = 424, m = tela(w, h), g = m.getContext("2d", { willReadFrequently: true }); g.drawImage(c, 0, 0, w, h); const p = g.getImageData(0, 0, w, h).data, cheia = [];
  for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11 < 200) n++; } cheia.push(n > w * .98 ? 2 : n > 3 ? 1 : 0); }
  if (cheia.filter((v) => v === 2).length > h * .5) cheia.forEach((v, y) => { if (v === 2) cheia[y] = 0; }); // a sheet dark all over: the painted rows are the paper, not a band
  let ini = 0, a = 0, z = h; let melhor = 0; for (let y = 0; y <= h; y++) if (y === h || cheia[y]) { if (y - ini > melhor) { melhor = y - ini; a = ini; z = y; } ini = y + 1; }
  const pt = 841.9 / h; return { topo: Math.min(300, Math.max(56, Math.round(a * pt + (a ? 22 : 56)))), base: Math.min(300, Math.max(56, Math.round((h - z) * pt + (z < h ? 20 : 56)))) };
}
async function lerLogo(src) { const i = await imagem(src), e = Math.min(1, 900 / i.naturalWidth, 600 / i.naturalHeight), c = tela(i.naturalWidth * e, i.naturalHeight * e); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); return { logo: logoLeve(c), lw: c.width, lh: c.height }; }

const partes = (titulo, dica, ...x) => el("fieldset.escolha", el("legend", titulo), dica && el("p.dica", dica), ...x);
const opcoes = (nome, lista, atual, muda) => el("div.fichas", { role: "radiogroup", ariaLabel: nome }, lista.map(([v, t]) => el("label", el("input", { type: "radio", name: nome, value: v, checked: v === atual, onchange: () => muda(v) }), el("span", t))));

// Opens the whole thing; answers with the letterhead ready to be kept, or null.
export function criarTimbre(antigo) {
  const E = window.Acesso.escritorio;
  return new Promise((pronto) => {
    let t = antigo ? { ...antigo } : null, saida = null; const d = dialogo("timbre-dlg"); d.addEventListener("close", () => pronto(saida));
    const cab = (h, p) => el("div.dlg-topo", el("div", el("h2", { tabIndex: -1 }, h), p && el("p.dica", p)), el("button.liso", { onclick: () => d.close() }, "Fechar"));
    const arq = el("input", { type: "file", accept: ".pdf,image/png,image/jpeg", hidden: true, onchange: async () => { const f = arq.files[0]; arq.value = ""; if (!f) return; if (/\.docx?$/i.test(f.name)) return recado("Esse é um Word. Abra no Word, salve como PDF e envie o PDF."); recado("Abrindo a folha…"); try { const r = await lerFolha(f); t = { ...(t && t.id ? { id: t.id } : {}), tipo: "folha", nome: (t && t.nome) || "Folha timbrada", ...r }; delete t.torta; editar(); recado(r.torta ? "Essa folha não é A4. Confira se não ficou esticada." : "Folha recebida."); } catch (e) { console.error(e); recado("Não consegui abrir esse arquivo. Envie um PDF, PNG ou JPG."); } } });
    const montar = async () => { t = { tipo: "montado", nome: "Timbre do escritório", nome0: E.nome, pos: "center", tam: "m", cor: "444444", linha: true, rodape: [E.nome, [E.endereco, [E.cidade, E.uf].filter(Boolean).join("/")].filter(Boolean).join(", "), [E.telefone, E.email].filter(Boolean).join("  |  ")].filter(Boolean).join("\n") }; if (E.logo) Object.assign(t, await lerLogo(E.logo).catch(() => ({}))); editar(); };
    function comeco() {
      d.replaceChildren(cab("Adicionar timbre", "O timbre é o topo e o rodapé que aparecem em todas as páginas."), el("div.duas",
        el("button.grande", { onclick: () => arq.click() }, el("b", "Já tenho a folha timbrada"), el("span", "Envie a folha vazia em PDF, PNG ou JPG. O sistema usa ela inteira, do jeito que é.")),
        el("button.grande", { onclick: montar }, el("b", "Montar um agora"), el("span", "Escolha a logo, a posição e o que vai no rodapé. Leva um minuto."))),
        el("p.dica", "A sua folha está em um arquivo do Word? Abra no Word, escolha Salvar como e depois PDF."), arq);
    }
    function editar() {
      const ver = el("div.papel"), nome = el("input", { maxLength: 80, value: t.nome || "", oninput: () => { t.nome = nome.value; } }); let espera; const pintar = () => { clearTimeout(espera); espera = setTimeout(() => amostra(ver, t).catch(console.error), 60); };
      const faixa = (k, rot) => { const mm = (v) => (v / 28.35).toFixed(1).replace(".", ",") + " cm", s = el("output", mm(t[k])), i = el("input", { type: "range", min: 30, max: 320, step: 4, value: t[k], ariaLabel: rot, oninput: () => { t[k] = Number(i.value); s.textContent = mm(t[k]); pintar(); } }); return el("label.faixa", el("span", rot, s), i); };
      const logo = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true, onchange: async () => { const f = logo.files[0]; logo.value = ""; if (!f) return; try { Object.assign(t, await lerLogo(await lerArquivo(f, "readAsDataURL"))); editar(); } catch (e) { recado("Não consegui abrir essa imagem. Tente PNG ou JPG."); } } });
      const rod = el("textarea", { rows: 4, value: t.rodape || "", oninput: () => { t.rodape = rod.value; pintar(); } }), cor = el("input.cor", { type: "color", value: "#" + (t.cor || "444444"), oninput: () => { t.cor = cor.value.slice(1); pintar(); } });
      const lado = t.tipo === "folha"
        ? [partes("Onde o texto fica", "O sistema já mediu. Se o texto encostar no timbre, arraste.", faixa("topo", "Espaço no topo"), faixa("base", "Espaço embaixo")), el("div", el("button", { onclick: () => arq.click() }, "Trocar a folha"))]
        : [partes("Logo", t.logo ? "" : "Sem logo, aparece o nome do escritório.", el("div.acoes-l", el("button", { onclick: () => logo.click() }, t.logo ? "Trocar a logo" : "Colocar a logo"), t.logo && el("button.liso", { onclick: () => { delete t.logo; editar(); } }, "Tirar"))),
          partes("Posição", "", opcoes("pos", [["left", "Esquerda"], ["center", "Centro"], ["right", "Direita"]], t.pos, (v) => { t.pos = v; pintar(); })), t.logo && partes("Tamanho da logo", "", opcoes("tam", [["p", "Pequena"], ["m", "Média"], ["g", "Grande"]], t.tam, (v) => { t.tam = v; pintar(); })),
          partes("Linha", "", el("div.acoes-l", el("label.marca", el("input", { type: "checkbox", checked: t.linha !== false, onchange: (e) => { t.linha = e.target.checked; pintar(); } }), "Mostrar a linha"), el("label.marca", cor, "Cor"))), campo("Rodapé", rod, "Cada linha daqui vira uma linha no rodapé."), logo];
      d.replaceChildren(cab(antigo ? "Mudar o timbre" : "Confira o timbre"), el("div.timbre-ed", el("div.timbre-op", ...lado.filter(Boolean), campo("Nome deste timbre", nome, "Só para você achar na lista.")), ver), arq,
        el("div.dlg-pe", !antigo && el("button", { onclick: comeco }, "Voltar"), el("button.primary", { onclick: () => { t.nome = (t.nome || "").trim() || "Timbre"; saida = t; d.close(); } }, "Salvar timbre"))); pintar();
    }
    d.showModal(); if (antigo) editar(); else comeco();
  });
}
