// Making a model, one step at a time: the document, the letterhead, what changes, and a test before saving.
import { el, campo, recado, limpar, $ } from "./comum.js?v=6";
import { abrir, abrirModelo, salvar, mostrar, soTexto, paragrafos, marcar, trocarCampos, usados, temTimbre, aplicarTimbre, deTexto, TOKEN } from "../../pdf/word/word.js?v=3";
import { TIPOS, lugares, tipoDe, extensoDe, tipoDoRotulo, lacuna, exemplo, escrito, advogados } from "./campos.js?v=6";
import { criarTimbre, amostra } from "./timbre.js?v=6";
import { formulario, baixar, ehPdf, lerPdf, mostrarPdf } from "./preencher.js?v=6";

const PASSOS = ["Documento", "Timbre", "O que muda", "Testar"], cel = () => matchMedia("(max-width: 900px)").matches;
// {NOME DO CLIENTE} asks "Nome do cliente"; CPF, RG and the like stay in capitals
const bonito = (r) => { const s = r[0].toLocaleUpperCase("pt-BR") + (r === r.toLocaleUpperCase("pt-BR") ? r.slice(1).toLocaleLowerCase("pt-BR") : r.slice(1)); return s.replace(/[\p{L}\p{N}]+/gu, (x) => (/^(cpf|cnpj|rg|oab|cep|uf|cnh|ctps|pis|inss|pix)$/i.test(x) ? x.toUpperCase() : x)); };
const igualar = (r) => r.replace(/_/g, " ").replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR");
const PALAVRA = /(?:R\$\s?)?(?:(?:\(\s?_+\s?\)\s?)?_+(?:\s?[.,\-/]\s?_+)+|_{3,}|[.…]{4,}|[\p{L}\p{N}]+(?:[.\-/'’,@][\p{L}\p{N}]+)*[ªº]?)/gu;

// o: { modelo, bytes, timbres(), guardarTimbre(t), guardar(m, bytes), sair(), apagar() }
export function editor(host, o) {
  const E = { nome: "", estado: "", campos: [], timbre: null, d: null, origem: "", antes: {}, ...(o.modelo ? JSON.parse(JSON.stringify(o.modelo)) : {}) }; E.antes = {}; E.cru = null; E.so = ""; E.guardar = !!o.modelo && !E.campos.length;
  let guardadas = []; // questions that left with the old letterhead: they come back if it does
  let trocado = !!o.modelo && !!E.timbre && E.timbre !== "word"; // saved with another letterhead: the first one is no longer in the file
  let passo = 0, sel = null, form = null, mexeu = false, valores = {};
  const corpo = el("div.ed-corpo"), trilha = el("ol.trilha"), pe = el("div.ed-pe"), erro = el("p.erro", { role: "alert", hidden: true });
  const falha = (m, bom) => { erro.textContent = m || ""; erro.classList.toggle("bom", !!bom); erro.hidden = !m; if (m) erro.scrollIntoView({ block: "nearest" }); return false; };
  const sair = el("button.liso", { onclick: () => { if (mexeu && !sair.dataset.ok) { sair.dataset.ok = 1; sair.textContent = "Sair sem salvar?"; setTimeout(() => { delete sair.dataset.ok; sair.textContent = "Sair"; }, 4000); return; } o.sair(); } }, "Sair");
  host.replaceChildren(el("div.ed", el("div.ed-topo", el("h2", o.modelo ? "Mudar modelo" : "Novo modelo"), trilha, sair), corpo, pe));
  const rot = (c) => ({ t: "[" + c.rotulo + "]", c: "campo" + (sel && sel.campo === c.id ? " vendo" : "") }), acha = (id) => [...E.campos, ...guardadas].find((c) => c.id === id);
  const novoId = () => [...E.campos, ...guardadas].reduce((m, c) => Math.max(m, c.id), 0) + 1;

  let andando = false; // two quick clicks count as one
  async function ir(n) { if (andando) return; andando = true; try { await irPara(n); } finally { andando = false; } }
  async function irPara(n) {
    falha(""); if (n > 0 && !(await podeSair(n))) return; passo = n; sel = form = null; if (n === 3) valores = Object.fromEntries(E.campos.map((c) => [c.id, valores[c.id] || exemplo(c, E.campos.filter((x) => x.tipo === "nome").indexOf(c))]));
    moldura(); corpo.className = "ed-corpo p" + n; await [p0, p1, p2, p3][n](); corpo.scrollTop = 0;
  }
  async function podeSair(n) {
    await fila; // the letterhead just chosen has to be in the file already
    if (passo === 0) { if (texto && !(await lerTexto())) return false; if (!E.d && !(E.guardar && E.cru)) return falha("Envie o arquivo ou escreva o texto para continuar."); if (!E.nome.trim()) { falha("Dê um nome para o modelo."); return false; } }
    if (passo === 2 && n === 3 && nova.nome.trim() && nova.texto.trim()) return falha("Falta clicar em Adicionar para incluir “" + nova.nome.trim() + "”. Se não quer mais, apague o que escreveu.");
    if (n === 3 && !E.campos.length) return falha("Adicione pelo menos uma coisa para trocar. Se não precisa trocar nada, volte ao passo 1 e marque Guardar do jeito que está."); return true;
  }

  // ---------- kept as it came ----------
  // E.guardar: nothing changes in it, it is only kept to be downloaded. E.cru: the very file that was sent. E.so: why its words can't be changed, when they can't.
  const porTexto = () => !!texto || (E.origem === "texto" && !E.cru), ultimo = () => (!E.guardar ? 3 : porTexto() ? 1 : 0);
  const dito = el("p");
  function moldura() {
    dito.textContent = E.guardar ? "Ele fica guardado sem trocar nada. A equipe abre e baixa quando precisar." : "Pode ser um que já está preenchido com os dados de um cliente. No passo 3 você diz o que quer trocar.";
    const n = passo, fimJa = n === ultimo(); trilha.style.display = ultimo() ? "" : "none";
    trilha.replaceChildren(...PASSOS.slice(0, ultimo() + 1).map((p, i) => el("li" + (i < n ? ".feito" : ""), { ariaCurrent: i === n ? "step" : "false" }, i < n || (o.modelo && i !== n) ? el("button.liso", { onclick: () => ir(i) }, el("i", i < n ? "✓" : String(i + 1)), el("span", p)) : [el("i", String(i + 1)), el("span", p)])));
    pe.replaceChildren(erro, n ? el("button", { onclick: () => ir(n - 1) }, "Voltar") : el("span"), el("button.primary", { onclick: fimJa ? acabar : () => ir(n + 1) }, fimJa ? "Salvar modelo" : "Continuar")); pe.querySelector(".primary").id = "ed-ir";
  }
  async function acabar() { if (andando || lendo) return; andando = true; try { if (E.guardar && !(await podeSair(passo + 1))) return; await fim(); } finally { andando = false; } }
  async function escolher0(v) {
    if (lendo || v === !!E.guardar) return; E.guardar = v; mexeu = true; falha("");
    if (texto) { if (v && E.fonte && texto.dataset.lido === texto.value.trim()) texto.value = E.fonte; delete texto.dataset.lido; moldura(); return; }
    if (!v && E.cru && !(E.d && E.campos.length)) { if (ehPdf(E.cru)) { await converter(); return; } try { await receber(E.cru); } catch (e) { console.error(e); E.guardar = true; falha("Não consegui ler o texto desse Word."); } }
    p0();
  }
  const escolha0 = () => { const l = (v, t, s, no) => el("label.timbre", el("input", { type: "radio", name: "destino", checked: !!E.guardar === v, disabled: !!no, onchange: () => escolher0(v) }), el("span", el("b", t), el("small", s))); return el("fieldset.escolha", el("legend", "O que você quer fazer com ele?"), el("div.timbres", l(false, "Trocar alguns dados", E.so || "Nome, CPF, valor. A equipe responde e o documento sai pronto.", E.so), l(true, "Guardar do jeito que está", "Não troca nada. Fica na lista para abrir e baixar quando precisar."))); };


  // ---------- 1. the document ----------
  let texto = null, rascunho = "", lendo = false; // rascunho: what was typed before going to look at the other option
  async function receber(bytes) {
    const d = await abrirModelo(bytes); if (paragrafos(d).filter((p) => p.parte === "document").map((p) => p.texto).join("").trim().length < 15) throw Object.assign(new Error("sem texto"), { code: "sem-texto" }); E.d = d; trocado = false; E.antes = {}; mexeu = true; const velhos = E.campos; E.campos = []; guardadas = [];
    // {Nome do cliente} typed in the file becomes a question by itself; one with a known name comes back as it was
    if (!E.guardar) for (const p of paragrafos(d)) for (let m; (m = p.texto.match(/\{\{?\s*([^{}\u27e6\u27e7]{1,80}?)\s*\}\}?/)); ) { const r = m[1].replace(/[_\s]+/g, " "), igual = (c) => igualar(c.rotulo) === igualar(r); let c = E.campos.find(igual); if (!c) { c = velhos.find(igual); const tipo = tipoDoRotulo(r); c = c ? { ...c } : { rotulo: bonito(r), tipo, extenso: extensoDe(tipo, "") }; if (!c.id || acha(c.id)) c.id = novoId(); E.campos.push(c); } marcar(d, [{ o: p, de: m.index, ate: m.index + m[0].length }], c.id); }
    if (E.timbre && typeof E.timbre === "string" && E.timbre !== "word" && (E.timbre === "nenhum" || o.timbres().some((t) => t.id === E.timbre))) await porTimbre(); else E.timbre = temTimbre(d) ? "word" : null;
  }
  const arq = el("input", { type: "file", accept: ".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document", hidden: true, onchange: async () => { const f = arq.files[0]; arq.value = ""; if (f) enviar(f); } });
  async function enviar(f) {
    if (/\.doc$/i.test(f.name)) return falha("Esse Word é do formato antigo (.doc). Abra no Word, escolha Salvar como, Documento do Word (.docx), e envie de novo.");
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") return enviarPdf(f);
    if (f.size > 6e6) return falha("Esse Word tem " + Math.round(f.size / 1e6) + " MB, e o limite é 6 MB. No Word, clique em uma imagem, depois em Formatar Imagem e Compactar Imagens. Salve e envie de novo.");
    try { const b = new Uint8Array(await f.arrayBuffer()); let so = ""; try { await receber(b); } catch (e) { if (e.code !== "sem-texto" || !temFigura(await abrir(b))) throw e; E.d = await abrirModelo(b); E.campos = []; E.antes = {}; guardadas = []; mexeu = true; so = "Esse Word é uma foto, sem texto escrito. Não dá para trocar dados nele."; } E.cru = b; E.so = so; if (so) E.guardar = true; E.origem = "word"; E.pdf = false; E.arquivo = f.name; if (!E.nome) E.nome = f.name.replace(/\.docx$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 120); falha(""); p0(); if (E.campos.length) recado(E.campos.length === 1 ? "O arquivo já veio com 1 dado marcado para trocar." : "O arquivo já veio com " + E.campos.length + " dados marcados para trocar."); } catch (e) { console.error(e); falha(e.code === "sem-texto" ? "Não achei texto nesse Word. Ele está vazio, ou o contrato está lá como foto. Envie um com o texto escrito." : "Não consegui abrir esse arquivo. Confira se é um Word (.docx) e se ele não tem senha."); }
  }
  // The PDF is read here and becomes a Word file; from then on it is the same as if a Word had been sent.
  async function enviarPdf(f) {
    if (f.size > 25e6) return falha("Esse PDF tem " + Math.round(f.size / 1e6) + " MB, e o limite é 25 MB. Envie só as páginas do contrato."); if (lendo) return; lendo = true; falha("Lendo o PDF…", true);
    try { const b = new Uint8Array(await f.arrayBuffer()); let so = ""; if (E.guardar) await conferePdf(b); else so = await virarWord(b); chegouPdf(b, so); E.arquivo = f.name; if (!E.nome) E.nome = f.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 120); falha(""); p0(); recado(E.guardar ? "PDF recebido." : "PDF recebido. Confira se o texto ficou certo."); }
    catch (e) { pdfRuim(e); } finally { lendo = false; }
  }
  const conferePdf = async (b) => { const d = await lerPdf(b); await d.getPage(1); d.loadingTask.destroy().catch(() => {}); };
  const chegouPdf = (b, so) => { E.cru = b; E.so = so; E.origem = "word"; E.pdf = true; mexeu = true; if (so || E.guardar) { E.guardar = true; E.d = null; E.campos = []; E.antes = {}; guardadas = []; } };
  // Reads the words of the PDF. When it has none that can be read, says why: it can still be kept as it is.
  async function virarWord(b) { try { const { dePdf } = await import("./de-pdf.js?v=6"); await receber((await dePdf(b.slice().buffer)).bytes); return ""; } catch (e) { const m = { "sem-texto": "Esse PDF é uma foto do papel. Não dá para trocar dados nele.", letras: "Não consegui ler as letras desse PDF. Não dá para trocar dados nele.", longo: "Esse PDF tem mais de 60 páginas. Não dá para trocar dados nele." }[e.code]; if (!m) throw e; await conferePdf(b); return m; } }
  const temFigura = (d) => [...d.xml.document.getElementsByTagName("*")].some((e) => /^(drawing|pict)$/.test(e.localName));
  async function converter() { lendo = true; falha("Lendo o PDF…", true); try { chegouPdf(E.cru, await virarWord(E.cru)); falha(""); } catch (e) { E.guardar = true; pdfRuim(e); } finally { lendo = false; } p0(); }
  function pdfRuim(e) { console.error(e); falha(e.name === "PasswordException" ? "Esse PDF tem senha. Abra com a senha, imprima salvando como PDF e envie o novo." : "Não consegui abrir esse PDF. Confira se o arquivo abre no seu aparelho e tente de novo."); }
  const emTexto = () => paragrafos(E.d).filter((p) => p.parte === "document").length ? [...E.d.xml.document.getElementsByTagName("w:p")].map((p) => p.textContent.replace(TOKEN, (m, id, g) => "{" + (g ? acha(Number(id)).rotulo.toLocaleUpperCase("pt-BR") : acha(Number(id)).rotulo) + "}")).join("\n") : "";
  async function lerTexto() { const v = texto.value.trim(); if (v.length < 15) return falha("Escreva ou cole o texto do documento."); if (texto.dataset.lido !== v) { await receber(await deTexto(v)); E.origem = "texto"; E.cru = null; E.so = ""; E.fonte = v; texto.dataset.lido = v; } return true; }
  const deQual = () => { const s = el("select", { onchange: () => { E.estado = s.value; mexeu = true; } }, o.estados.map((x) => el("option", { value: x.id, selected: x.id === E.estado }, x.nome))); return campo("Estado", s, "O modelo aparece só na aba desse estado."); };
  function p0() {
    texto = null; const nome = el("input", { maxLength: 120, value: E.nome, placeholder: "Ex.: Contrato de honorários", oninput: () => { E.nome = nome.value; mexeu = true; } });
    const escrever = (v) => { texto = el("textarea.texto", { rows: 14, value: v || "", placeholder: "CONTRATO DE HONORÁRIOS\n\nCONTRATANTE: Maria da Silva, CPF 000.000.000-00…", oninput: () => { mexeu = true; } }); if (v && E.d) texto.dataset.lido = v.trim(); quadro.replaceChildren(campo("Texto do documento", texto, "Cole o texto pronto ou escreva aqui. A primeira linha vira o título. Linha toda em maiúsculas vira subtítulo."), el("div", el("button.liso", { onclick: () => { rascunho = texto.value; texto = null; E.d = null; E.origem = ""; E.campos = []; p0(); } }, "Prefiro enviar um arquivo"))); if (!v) texto.focus(); if (passo === 0 && pe.firstChild) moldura(); };
    const quadro = el("div.quadro"), solta = { ondragover: (e) => { e.preventDefault(); quadro.classList.add("solta"); }, ondragleave: () => quadro.classList.remove("solta"), ondrop: (e) => { e.preventDefault(); quadro.classList.remove("solta"); if (e.dataTransfer.files[0]) enviar(e.dataTransfer.files[0]); } }; Object.assign(quadro, solta);
    if (E.d && E.origem === "texto") escrever(emTexto());
    else if (E.guardar && E.cru) { const ver = el("div.papel"); quadro.replaceChildren(el("div.recebido", el("div", el("b", E.arquivo || "Documento guardado"), el("p.dica", E.so ? E.so + " Mas dá para guardar do jeito que está." : "Fica guardado igual ao arquivo que você enviou, com o timbre e tudo."), el("div.acoes-l", el("button", { onclick: () => arq.click() }, "Enviar outro arquivo"))), ver)); if (ehPdf(E.cru)) lerPdf(E.cru).then((d) => mostrarPdf(d, ver, 1)).catch(console.error); else abrirModelo(E.cru).then((d) => mostrar(d, ver, { valor: () => null })).catch(console.error); }
    else if (E.d) { const ver = el("div.papel"); quadro.replaceChildren(el("div.recebido", el("div", el("b", E.arquivo || "Documento recebido"), el("p.dica", E.pdf ? "O PDF virou um Word, para poder ser preenchido. Confira se o texto ficou certo. Se algo saiu do lugar, baixe o Word, arrume e envie de novo." : "Quer mudar alguma frase? Baixe o Word, mude no seu computador e envie de novo. O que você já adicionou volta marcado."), el("div.acoes-l", el("button", { onclick: () => arq.click() }, "Enviar outro arquivo"), el("button", { onclick: baixarModelo }, "Baixar este Word"))), ver)); mostrar(E.d, ver, { valor: (id) => rot(acha(id)) }).catch(console.error); }
    else quadro.replaceChildren(el("div.duas", el("button.grande", { onclick: () => arq.click() }, el("b", "Enviar Word ou PDF"), el("span", E.guardar ? "O arquivo fica guardado igualzinho ao que você enviar. Pode ser até um PDF escaneado." : "O contrato que você já usa. No Word (.docx), letra, logo e timbre ficam iguais. O PDF é lido e montado de novo.")), el("button.grande", { onclick: () => escrever(rascunho) }, el("b", "Escrever ou colar o texto"), el("span", "Para quem não tem o arquivo. O timbre você escolhe no próximo passo."))));
    corpo.replaceChildren(...[el("div.ed-dito", el("h3", "Qual é o documento?"), dito), quadro, !(o.modelo && o.modelo.campos.length && !E.cru) && escolha0(), campo("Nome do modelo", nome, "É o nome que a equipe vai ver na lista."), o.modelo && o.modelo.estado && deQual(), arq, o.modelo && el("div", apagar())].filter(Boolean)); moldura();
  }
  async function baixarModelo() { const d = await abrir(await salvar(E.d)); trocarCampos(d, (id, g) => "{" + (g ? acha(id).rotulo.toLocaleUpperCase("pt-BR") : acha(id).rotulo) + "}"); baixar(await salvar(d, "blob"), (limpar(E.nome) || "modelo") + ".docx"); }
  const apagar = () => { const b = el("button.liso.perigo", { onclick: () => { if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = "Sim, apagar este modelo"; return; } o.apagar(); } }, "Apagar este modelo"); return b; };

  // ---------- 2. the letterhead ----------
  // One at a time: two at once would leave two tops in the same file. Only the last one chosen matters.
  let fila = Promise.resolve(), pedido = 0;
  const porTimbre = () => { const n = ++pedido; return (fila = fila.catch(() => {}).then(async () => { if (n === pedido) await aplicarTimbre(E.d, E.timbre === "word" || !E.timbre ? null : E.timbre === "nenhum" ? "nenhum" : o.timbres().find((t) => t.id === E.timbre) || null); })); };
  async function p1() {
    const ver = el("div.papel"), lista = el("div.timbres", { role: "radiogroup", ariaLabel: "Timbre" }), tem = !trocado && temTimbre(E.d); if (!E.timbre) E.timbre = tem ? "word" : o.timbres().length ? o.timbres()[0].id : "nenhum";
    const pintar = async () => { await porTimbre(); await mostrar(E.d, ver, { valor: (id) => rot(acha(id)) }); };
    const linha = (v, t, s, x) => el("label.timbre", el("input", { type: "radio", name: "timbre", value: v, checked: E.timbre === v, onchange: () => { E.timbre = v; mexeu = true; pintar(); } }), x, el("span", el("b", t), el("small", s)));
    const mini = (t) => { const m = el("div.mini"); amostra(m, t).catch(console.error); return m; };
    const sumiu = E.timbre !== "word" && E.timbre !== "nenhum" && !o.timbres().some((t) => t.id === E.timbre) && E.timbre; // the letterhead left the list, but the model still carries it
    const listar = () => lista.replaceChildren(...[sumiu && linha(sumiu, "O timbre deste modelo", "Foi apagado da lista, mas continua aqui."), tem && linha("word", E.pdf ? "O timbre que já está no PDF" : "O timbre que já está no Word", "Sai igual ao arquivo que você enviou."), ...o.timbres().map((t) => linha(t.id, t.nome, t.tipo === "folha" ? "Folha timbrada" : "Montado aqui", mini(t))), linha("nenhum", "Sem timbre", "Folha branca.")].filter(Boolean));
    listar(); corpo.replaceChildren(el("div.lados", el("div.lado-a", el("div.ed-dito", el("h3", "Qual timbre vai no documento?"), el("p", "É o topo e o rodapé que aparecem em todas as páginas.")), lista, el("div", el("button", { onclick: async () => { const t = await criarTimbre(); if (!t) return; E.timbre = o.guardarTimbre(t); mexeu = true; listar(); pintar(); } }, "Adicionar timbre"))), el("div.rolo", ver))); pintar().catch(console.error);
  }

  // ---------- 3. what changes ----------
  // The person gives it a name and says how it is written today. The tool only finds the places; which of them change is the person's choice.
  let vista = null, folha = null, painel = null, baixo = null, novo = null, espera = 0; const leitura = () => folha.classList.contains("leitura"); // stays as it opened when the tablet is turned
  let nova = { nome: "", texto: "", ponto: null, sim: new Set() }, toque = null; // ponto: the words clicked in the document; toque: words touched on the phone, not taken yet
  const nums = new WeakMap(); let seq = 0; const chave = (x) => { if (!nums.has(x.o.p)) nums.set(x.o.p, ++seq); return nums.get(x.o.p) + ":" + x.de; };
  const curto = (t) => (t.length > 46 ? t.slice(0, 44) + "…" : t), contar = (n) => n + (n === 1 ? " lugar" : " lugares");
  function achadosAgora() { const p = nova.ponto; if (p && (lacuna(nova.texto) || !lugares(E.d, nova.texto).length)) { const o = paragrafos(E.d).find((x) => x.p === p.p); return o ? [{ o, de: p.de, ate: p.ate, texto: o.texto.slice(p.de, p.ate) }] : []; } return nova.texto.trim() ? lugares(E.d, nova.texto) : []; }
  const visiveis = () => achadosAgora().filter((x) => !x.escondido);
  function p2() {
    clearTimeout(espera); toque = null; folha = el(cel() ? "div.leitura" : "div.papel.marcavel"); painel = el("div.lado-a"); baixo = el("div.baixo", { hidden: true }); novo = fazerNovo(); corpo.replaceChildren(el("div.lados", painel, el("div.rolo", folha)), baixo); folha.addEventListener("click", aoClicar); folha.addEventListener("mouseup", aoArrastar); return repintar();
  }
  async function repintar() { const y = corpo.scrollTop; pintarPainel(); await pintarFolha(); corpo.scrollTop = y; }
  async function pintarFolha() {
    const l = visiveis(), riscos = sel ? [] : l.map((x) => ({ p: x.o.p, de: x.de, ate: x.ate, c: l.length === 1 || nova.sim.has(chave(x)) ? "sel" : "nao", k: chave(x) })); if (toque) { for (let i = riscos.length; i--; ) if (riscos[i].p === toque.p && riscos[i].ate > toque.de && riscos[i].de < toque.ate) riscos.splice(i, 1); riscos.push({ ...toque, c: "sel", k: "" }); }
    const op = { valor: (id) => rot(acha(id)), riscos }; if (leitura()) vista = soTexto(E.d, folha, op); else { const r = await mostrar(E.d, folha, op); if (r) vista = r; }
  }
  const doTexto = (t) => paragrafos(E.d).find((p) => p.ts.some((x) => x.t === t));
  function pontoEm(no, off) { const s = no && (no.nodeType === 3 ? no.parentNode : no).closest("[data-t]"); if (!s || !folha.contains(s)) return null; const t = vista.ts[Number(s.dataset.t)], p = doTexto(t); return p ? { p, pos: p.ts.find((x) => x.t === t).de + Number(s.dataset.o) + off } : null; }
  let arrastou = 0;
  function aoArrastar() { const g = getSelection(); if (!g || g.isCollapsed || leitura()) return; const a = pontoEm(g.anchorNode, g.anchorOffset), b = pontoEm(g.focusNode, g.focusOffset); if (!a || !b) return; if (a.p.p !== b.p.p) { g.removeAllRanges(); arrastou = Date.now(); recado("Selecione um pedaço de cada vez, na mesma frase."); return; } let de = Math.min(a.pos, b.pos), ate = Math.max(a.pos, b.pos); const s = a.p.texto; while (de < ate && /\s/.test(s[de])) de++; while (ate > de && /\s/.test(s[ate - 1])) ate--; for (const m of s.matchAll(PALAVRA)) { if (m.index < de && m.index + m[0].length > de) de = m.index; if (m.index < ate && m.index + m[0].length > ate) ate = m.index + m[0].length; } g.removeAllRanges(); arrastou = Date.now(); if (ate > de) escolher(a.p, de, ate); }
  function aoClicar(e) {
    if (Date.now() - arrastou < 80) return; const c = e.target.closest("span[data-c]"); if (c) return abrirCampo(Number(c.dataset.c));
    const q = document.caretPositionFromPoint ? document.caretPositionFromPoint(e.clientX, e.clientY) : (() => { const x = document.caretRangeFromPoint(e.clientX, e.clientY); return x && { offsetNode: x.startContainer, offset: x.startOffset }; })(), a = q && pontoEm(q.offsetNode, q.offset); if (!a) return;
    const r = !toque && !sel && e.target.closest("[data-r]"), l = visiveis(); if (r && r.dataset.r && l.length > 1) return alternar(r.dataset.r); // one of the places found: yes or no
    const m = [...a.p.texto.matchAll(PALAVRA)].find((x) => a.pos >= x.index && a.pos <= x.index + x[0].length); if (!m) return; let de = m.index, ate = de + m[0].length; const s = leitura() ? toque : nova.ponto;
    if (s && s.p === a.p.p) { if (de >= s.de && ate <= s.ate) { if (leitura()) { toque = null; repintar(); } else usarTexto("", null); return; } de = Math.min(de, s.de); ate = Math.max(ate, s.ate); } escolher(a.p, de, ate);
  }
  function escolher(p, de, ate) { const t = p.texto.slice(de, ate); if (/[⟦⟧]/.test(t)) { recado("Aí no meio já tem uma coisa que troca. Escolha só o pedaço que falta."); return; } sel = form = null; if (leitura()) { toque = { p: p.p, de, ate, texto: t }; repintar(); } else usarTexto(t, { p: p.p, de, ate }); }
  function usarTexto(t, ponto) { nova = { ...nova, texto: t.replace(/\s+/g, " "), ponto, sim: new Set() }; if (ponto) { const x = achadosAgora().find((y) => y.o.p === ponto.p && y.de < ponto.ate && y.ate > ponto.de); if (x) nova.sim.add(chave(x)); } falha(""); novo.ler(); repintar(); if (ponto && !nova.nome.trim()) novo.nome.focus({ preventScroll: true }); }
  function alternar(k) { nova.sim.has(k) ? nova.sim.delete(k) : nova.sim.add(k); novo.achou(); pintarFolha(); }
  function abrirCampo(id) { const c = acha(id); toque = null; sel = { campo: id }; form = { ...c, opcoes: [...(c.opcoes || [])] }; repintar(); }
  const soltar = () => { sel = form = null; repintar(); };

  // The box where something new is added. It is made once, so that typing never loses its place.
  function fazerNovo() {
    const nome = el("input", { maxLength: 80, autocomplete: "off", placeholder: "Ex.: Nome do contratante", oninput: () => { nova.nome = nome.value; avisar(""); falha(""); } });
    const texto = el("input", { maxLength: 400, autocomplete: "off", placeholder: "Ex.: Maria da Silva", oninput: () => { nova = { ...nova, texto: texto.value, ponto: null, sim: new Set() }; avisar(""); falha(""); clearTimeout(espera); espera = setTimeout(() => { achou(); pintarFolha(); }, 250); } });
    const onde = el("div.onde", { role: "status" }), er = el("div.erro", { role: "alert", hidden: true }), avisar = (m, b) => { er.replaceChildren(...[m, b].filter(Boolean)); er.hidden = !m; };
    const f = el("form.novo-c", { noValidate: true, onsubmit: (e) => { e.preventDefault(); adicionar(); } }, campo("1. O que você quer trocar?", nome), campo("2. Como está escrito hoje?", texto), onde, er, el("button.primary", { type: "submit" }, "Adicionar"));
    const frase = (x) => { const limpo = (s) => s.replace(TOKEN, (m, id) => "[" + acha(Number(id)).rotulo + "]").replace(/\s+/g, " "); let a = limpo(x.o.texto.slice(0, x.de)), z = limpo(x.o.texto.slice(x.ate)); if (a.length > 44) a = "…" + a.slice(-40).replace(/^\S*\s/, ""); if (z.length > 34) z = z.slice(0, 30).replace(/\s\S*$/, "") + "…"; return el("span", a, el("mark", x.texto), z, x.o.parte !== "document" && el("small", /^header/.test(x.o.parte) ? "No topo da página" : /^footer/.test(x.o.parte) ? "No rodapé da página" : "Em uma nota")); };
    function achou() {
      const l = visiveis(), t = nova.texto.trim(); if (!t) return onde.replaceChildren(el("p.dica", leitura() ? "Ou toque na palavra no documento, mais abaixo." : "Ou clique na palavra no documento."));
      if (!l.length) { const ja = E.campos.find((c) => E.antes[c.id] && igualar(E.antes[c.id]) === igualar(t)); return onde.replaceChildren(el("p.nada", ja ? "Isso você já adicionou, em “" + ja.rotulo + "”." : lacuna(t) ? "Para trocar um espaço em branco, " + (leitura() ? "toque" : "clique") + " nele no documento." : "Não achei isso no documento. Confira se está escrito igual.")); }
      if (l.length === 1) return onde.replaceChildren(el("p.achou", "Achei em 1 lugar. Veja em azul no documento."));
      const todos = l.every((x) => nova.sim.has(chave(x))), rolagem = onde.querySelector("ul") ? onde.querySelector("ul").scrollTop : 0, ul = el("ul", l.map((x) => { const k = chave(x), i = el("input", { type: "checkbox", checked: nova.sim.has(k), onchange: () => { avisar(""); alternar(k); onde.querySelector('[data-k="' + k + '"]').focus(); } }); i.dataset.k = k; return el("li", el("label.lug", i, frase(x))); }));
      onde.replaceChildren(el("div.onde-t", el("b", "Achei em " + l.length + " lugares. Onde deve trocar?"), el("button.liso", { onclick: () => { avisar(""); nova.sim = new Set(todos ? [] : l.map(chave)); achou(); pintarFolha(); } }, todos ? "Desmarcar" : "Marcar todos")), ul); ul.scrollTop = rolagem;
    }
    function adicionar(junto) {
      clearTimeout(espera); achou(); const r = nova.nome.replace(/[{}⟦⟧\p{Cc}]/gu, "").replace(/\s+/g, " ").trim(), tudo = achadosAgora(), l = tudo.filter((x) => !x.escondido); let sim = l.length === 1 ? l : l.filter((x) => nova.sim.has(chave(x)));
      if (!r) { avisar("Escreva o que você quer trocar."); nome.focus(); return; } if (!nova.texto.trim()) { avisar("Escreva como está no documento hoje."); texto.focus(); return; } if (!l.length) { avisar("Falta achar no documento."); texto.focus(); pintarFolha(); return; } if (!sim.length) { avisar("Marque onde deve trocar."); pintarFolha(); return; }
      const igual = E.campos.find((c) => igualar(c.rotulo) === igualar(r)); if (igual && !junto) { avisar("“" + igual.rotulo + "” já está na lista. Se for outra coisa, mude o nome.", el("button", { onclick: () => adicionar(true) }, "É a mesma, trocar aqui também")); return; }
      if (sim.length === l.length) sim = tudo; // a top or bottom that no page uses keeps no old name inside the file
      const id = igual ? igual.id : novoId(), t = sim[0].texto; if (!igual) { const tipo = tipoDe(r, sim, sim[0].o.texto.slice(0, sim[0].de)); E.campos.push({ id, tipo, rotulo: r, livre: false, extenso: lacuna(t) ? extensoDe(tipo, "") : tipo === "valor" ? sim.some((x) => /\(/.test(x.texto)) : extensoDe(tipo, t) }); E.antes[id] = t; }
      const vistos = sim.filter((x) => !x.escondido).length, por = new Map(); for (const x of sim) por.set(x.o, [...(por.get(x.o) || []), x]); for (const v of por.values()) marcar(E.d, v, id); mexeu = true; nova = { nome: "", texto: "", ponto: null, sim: new Set() }; ler(); avisar(""); falha(""); recado("“" + (igual ? igual.rotulo : r) + "” adicionado em " + contar(vistos) + "."); repintar(); if (!leitura()) nome.focus({ preventScroll: true });
    }
    const ler = () => { nome.value = nova.nome; texto.value = nova.texto; achou(); avisar(""); }; Object.assign(f, { ler, achou, nome }); queueMicrotask(ler); return f;
  }
  function pintarPainel() {
    const conta = usados(E.d), todas = [...E.campos, ...guardadas]; E.campos = todas.filter((c) => conta.has(c.id)); guardadas = todas.filter((c) => !conta.has(c.id)); const ordem = [...conta.keys()]; E.campos.sort((a, b) => ordem.indexOf(a.id) - ordem.indexOf(b.id));
    const cx = form ? ficha() : toque ? barra() : null; baixo.hidden = !(cx && leitura()); baixo.replaceChildren(...(cx && leitura() ? [cx] : [])); if (cx && !leitura()) { painel.replaceChildren(cx); return; }
    const lista = el("div.perg", { hidden: !E.campos.length }, el("b", "Já adicionados"), el("ul", E.campos.map((c) => el("li", el("button.linha", { onclick: () => abrirCampo(c.id) }, el("span", el("b", c.rotulo), E.antes[c.id] && el("small", "No documento: ", el("i", curto(E.antes[c.id])))), el("small.vezes", contar(conta.get(c.id))), el("em", "Mudar"))))));
    if (novo.parentNode === painel) painel.lastChild.replaceWith(lista); else painel.replaceChildren(el("div.ed-dito", el("h3", "O que você quer trocar em cada contrato?")), novo, lista); novo.achou();
  }
  const barra = () => el("div.barra-sel", el("p", "“" + toque.texto + "”"), el("p.dica", "Para pegar mais de uma palavra, toque também na última."), el("div.acoes-l", el("button", { onclick: () => { toque = null; repintar(); } }, "Cancelar"), el("button.primary", { onclick: () => { const t = toque; toque = null; usarTexto(t.texto, t); novo.scrollIntoView({ block: "start" }); } }, "Trocar isto")));
  function ficha() {
    const c0 = acha(sel.campo), er = el("p.erro", { hidden: true, role: "alert" }), rotulo = el("input", { maxLength: 80, value: form.rotulo, oninput: () => { form.rotulo = rotulo.value; } }), ruim = (m) => { er.textContent = m; er.hidden = false; };
    const extra = el("div.extra"), pintar = () => extra.replaceChildren(...[form.tipo === "opcoes" && (() => { const t = el("textarea", { rows: 4, value: form.opcoes.join("\n"), oninput: () => { form.opcoes = t.value.split("\n"); er.hidden = true; } }); return campo("Opções", t, "Uma em cada linha. Exemplo: solteiro, casado, divorciado."); })(),
      form.tipo === "valor" && marca("Escrever também por extenso", form.extenso !== false, (v) => { form.extenso = v; }, "R$ 1.500,00 (mil e quinhentos reais)"), form.tipo === "data" && marca("Escrever o mês por extenso", !!form.extenso, (v) => { form.extenso = v; }, "05 de março de 2026"),
      form.tipo === "advogado" && !advogados().length && el("p.dica", "Ainda não tem ninguém na lista.")].filter(Boolean));
    const marca = (t, v, f, ex) => el("label.marca", el("input", { type: "checkbox", checked: v, onchange: (e) => f(e.target.checked) }), el("span", t, ex && el("small", ex)));
    const tipos = el("div.fichas", { role: "radiogroup", ariaLabel: "Tipo" }, Object.entries(TIPOS).map(([k, t]) => el("label", el("input", { type: "radio", name: "tipo", checked: form.tipo === k, onchange: () => { form.tipo = k; form.extenso = extensoDe(k, E.antes[sel.campo] || ""); pintar(); } }), el("span", t.nome)))); pintar();
    const ok = () => { const r = rotulo.value.replace(/[{}⟦⟧\p{Cc}]/gu, "").replace(/\s+/g, " ").trim(), ops = [...new Set(form.opcoes.map((x) => x.trim()).filter(Boolean))]; if (!r) { ruim("Escreva o nome."); rotulo.focus(); return; } if (E.campos.some((c) => c.id !== sel.campo && igualar(c.rotulo) === igualar(r))) { ruim("Já existe outro com esse nome."); rotulo.focus(); return; } if (form.tipo === "opcoes" && ops.length < 2) { ruim("Escreva pelo menos duas opções, uma em cada linha."); return; }
      const i = E.campos.findIndex((x) => x.id === sel.campo); E.campos[i] = { id: sel.campo, tipo: form.tipo, rotulo: r, extenso: form.extenso, livre: form.livre, ...(form.tipo === "opcoes" ? { opcoes: ops } : {}) }; delete valores[sel.campo]; mexeu = true; soltar(); };
    const fixo = el("input", { maxLength: 300 }), fica = campo("O que fica escrito no lugar?", fixo, "Vai sair igual em todos os documentos. Escreva e toque de novo em Não trocar mais."); fica.hidden = true; // a model saved before no longer knows the words that were there
    return el("form.ficha", { noValidate: true, onsubmit: (e) => { e.preventDefault(); ok(); } }, el("div.ed-dito", el("h3", "Mudar"), E.antes[c0.id] && el("p", "No documento: " + curto(E.antes[c0.id]))), campo("Nome", rotulo), el("fieldset.escolha", el("legend", "Que tipo de dado é?"), tipos), extra, marca("Pode ficar em branco", form.livre, (v) => { form.livre = v; }), er,
      el("div.acoes-l", el("button.primary", { type: "submit" }, "Salvar"), el("button", { onclick: soltar }, "Cancelar"), fica, el("button.liso.perigo", { onclick: () => { const id = sel.campo, v = E.antes[id] || fixo.value.trim(); if (!v) { fica.hidden = false; fixo.focus(); return; } trocarCampos(E.d, (x, g) => (x === id ? (g ? v.toLocaleUpperCase("pt-BR") : v) : null)); nova.ponto = null; nova.sim = new Set(); mexeu = true; soltar(); } }, "Não trocar mais")));
  }

  // ---------- 4. trying it out ----------
  function p3() {
    const ver = el("div.papel"), pintar = () => mostrar(E.d, ver, { valor: (id) => { const c = acha(id), v = escrito(c, valores[id]); return v ? { t: v, c: "campo" } : rot(c); } }).catch(console.error);
    corpo.replaceChildren(el("div.lados", el("div.lado-a", el("div.ed-dito", el("h3", "Teste antes de salvar"), el("p", "É isto que a equipe vai ver. Os dados são inventados: mude e veja no documento.")), formulario(E.campos, valores, pintar)), el("div.rolo", ver))); pintar();
  }
  async function fim() { const b = $("ed-ir"); b.disabled = true; b.textContent = "Salvando…"; const demora = setTimeout(() => falha("A internet está lenta ou caiu. Deixe esta tela aberta: o modelo é salvo assim que ela voltar."), 12000); try { const b = E.guardar && E.cru ? E.cru : await salvar(E.d); if (b.length > 8e6) throw Object.assign(new Error("arquivo pesado"), { code: "pesado" }); await o.guardar({ nome: E.nome.trim(), estado: E.estado, campos: E.guardar ? [] : E.campos, timbre: E.guardar && E.cru ? "word" : E.timbre, origem: E.origem, arquivo: E.arquivo || "" }, b); clearTimeout(demora); } catch (e) { clearTimeout(demora); console.error(e); b.disabled = false; b.textContent = "Salvar modelo"; falha(e.code === "permission-denied" ? "Você não tem permissão para salvar modelos." : e.code === "pesado" ? "Esse documento ficou pesado demais para salvar. O limite é 8 MB. " + (E.guardar && E.pdf ? "Diminua o PDF e envie de novo." : "Diminua as imagens do Word e envie de novo.") : "Não consegui salvar. Tente de novo."); } }
  return (async () => { if (o.bytes) { const pdf = ehPdf(o.bytes); if (E.guardar && E.origem !== "texto") { E.cru = o.bytes; E.pdf = pdf; } if (!pdf) E.d = await abrirModelo(o.bytes, E.timbre); } await ir(0); })();
}
