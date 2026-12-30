// The Word file becomes a PDF here, in the browser: the pages are drawn off screen and every word goes to the PDF as real text.
import { abrir, folhasSoltas } from "./word.js?v=3";
import { gerarPdf } from "./papel-pdf.js?v=3";
const script = (src) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = new URL(src, import.meta.url).href; s.onload = ok; s.onerror = () => no(new Error(src)); document.head.append(s); });
let pronto; const libs = () => (pronto = pronto || Promise.all([window.JSZip || script("./lib/jszip.min.js"), window.fontkit || script("./lib/fontkit.min.js")]).catch((e) => { pronto = null; throw e; }));
// What may look different from the Word. The person is told, so nothing goes missing in silence.
const AVISOS = { corte: "um trecho não coube na folha", figura: "uma figura ou gráfico pode não ter saído", formula: "fórmulas saem como texto simples", colunas: "o texto em colunas saiu em uma coluna só", alteracoes: "as alterações marcadas saíram como aceitas", sinal: "algum símbolo pode não ter saído" };
export async function wordParaPdf(bytes, nome) {
  await libs(); const avisos = new Set(), d = await abrir(bytes); let paginas = 0;
  const pdf = await folhasSoltas(d, (l) => { paginas = l.length; return gerarPdf(l, nome.replace(/\.docx$/i, ""), "", avisos); }, { avisos });
  return { bytes: await pdf.arrayBuffer(), paginas, avisos: Object.keys(AVISOS).filter((k) => avisos.has(k)).map((k) => AVISOS[k]) };
}
