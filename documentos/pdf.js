// Draws a model as PDF with pdfmake: same paragraphs, runs and formatting as the Word model,
// the model's own letterhead as page background, and the filled-in values in place of {campos}.
(function (global) {
  const FONTES = {
    Arial: "LiberationSans", Times: "LiberationSerif", Calibri: "Carlito", Trebuchet: "Inter", Lucida: "DejaVuSans",
  };
  const base = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^/]*$/, "") : "";
  const F = (f) => base + "fontes/" + f;
  const ARQUIVOS_FONTES = {
    LiberationSans: { normal: F("LiberationSans-Regular.ttf"), bold: F("LiberationSans-Bold.ttf"), italics: F("LiberationSans-Italic.ttf"), bolditalics: F("LiberationSans-BoldItalic.ttf") },
    LiberationSerif: { normal: F("LiberationSerif-Regular.ttf"), bold: F("LiberationSerif-Bold.ttf"), italics: F("LiberationSerif-Italic.ttf"), bolditalics: F("LiberationSerif-BoldItalic.ttf") },
    Carlito: { normal: F("Carlito-Regular.ttf"), bold: F("Carlito-Bold.ttf"), italics: F("Carlito-Regular.ttf"), bolditalics: F("Carlito-BoldItalic.ttf") },
    Inter: { normal: F("Inter-Regular.otf"), bold: F("Inter-Bold.otf"), italics: F("Inter-Italic.otf"), bolditalics: F("Inter-BoldItalic.otf") },
    DejaVuSans: { normal: F("DejaVuSans.ttf"), bold: F("DejaVuSans-Bold.ttf"), italics: F("DejaVuSans.ttf"), bolditalics: F("DejaVuSans-Bold.ttf") },
  };
  // Natural line height of each face, as a multiple of the font size (Word's "single" spacing).
  const ALTURA = { LiberationSans: 1.149, LiberationSerif: 1.149, Carlito: 1.22, Inter: 1.21, DejaVuSans: 1.164 };

  // Replace {campo} in a text. Unknown fields stay visible so a missing value is never silent.
  function preencher(texto, dados) {
    return texto.replace(/\{([A-Za-z_]+)\}/g, (m, k) => (dados[k] != null && dados[k] !== "" ? String(dados[k]) : m));
  }

  // Expand {#custodiados}{nome} … {sep}{/custodiados} into one bold run per name + its separator.
  function expandirListas(runs, dados) {
    const out = [];
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      const m = r.x && r.x.match(/\{#([a-z_]+)\}/);
      if (!m) { out.push(r); continue; }
      const chave = m[1];
      let j = i; while (j < runs.length && !(runs[j].x || "").includes("{/" + chave + "}")) j++;
      const modelo = runs.slice(i, j + 1).map((x) => ({ ...x, x: x.x.replace("{#" + chave + "}", "").replace("{/" + chave + "}", "") }));
      // inside a list, empty values are real (the last name has no separator), so replace them as they are
      (dados[chave] || []).forEach((item) => modelo.forEach((x) => out.push({ ...x, x: x.x.replace(/\{([A-Za-z_]+)\}/g, (m, k) => (k in item ? String(item[k]) : m)) })));
      i = j;
    }
    return out;
  }

  // Word models often have body paragraphs a few points apart (34, 36, 44, 48 pt), so clauses don't line up.
  // The most common body indent wins and close ones snap to it (only when the model clearly has one).
  function recuoPadrao(blocks) {
    const corpo = blocks.filter((b) => b.t === "p" && !b.empty && b.a !== "center" && b.a !== "right" && b.il >= 25 && b.il <= 55);
    const moda = (vals) => { const c = {}; vals.forEach((v) => (c[v] = (c[v] || 0) + 1)); const [v, n] = Object.entries(c).sort((a, d) => d[1] - a[1])[0] || []; return [Number(v), n || 0]; };
    const [il, n] = moda(corpo.map((b) => b.il));
    if (n < 3) return null;
    const [ir] = moda(corpo.map((b) => b.ir).filter((v) => v < 40));
    return { il, ir: ir || 0 };
  }
  function alinhar(b, padrao) {
    if (!padrao || b.t !== "p" || b.a === "center" || b.a === "right" || !(b.il >= 25 && b.il <= 55)) return b;
    return { ...b, il: padrao.il, fi: b.fi > 0 && b.fi < 5 ? 0 : b.fi, ir: b.ir < 40 ? padrao.ir : b.ir };
  }

  function paragrafo(b, dados, extraTopo) {
    if (b.empty != null && !(b.runs || []).length) {
      return { text: " ", fontSize: b.empty, font: "LiberationSans", lineHeight: lh(b, "LiberationSans", b.empty), margin: [b.il || 0, (b.sb || 0) + (extraTopo || 0), b.ir || 0, b.sa || 0] };
    }
    // Join neighbouring pieces with the same look: Word often splits one word into several pieces
    // ("CL" + "Á" + "USULA"), and justified text would otherwise put gaps between them.
    const runs = [];
    expandirListas(b.runs || [], dados).forEach((r) => {
      const ult = runs[runs.length - 1];
      if (ult && ult.b === r.b && ult.i === r.i && ult.u === r.u && ult.c === r.c && ult.s === r.s) ult.x += r.x;
      else runs.push({ ...r });
    });
    // Justified text in pdfmake adds space between every piece of a line. So a piece must never end in the
    // middle of a word: punctuation glued to a bold name ("SANTOS" + ", inscrita") joins the name's piece.
    for (let k = 1; k < runs.length; k++) {
      const ant = runs[k - 1], cur = runs[k];
      if (/\S$/.test(ant.x) && /^\S/.test(cur.x)) {
        const m = cur.x.match(/^\S+/)[0];
        ant.x += m; cur.x = cur.x.slice(m.length);
        if (!cur.x) { runs.splice(k, 1); k--; }
      }
    }
    const principal = runs.find((r) => r.x.trim()) || runs[0] || { f: "Arial", s: 11 };
    const fam = FONTES[principal.f] || "LiberationSans";
    const texto = [];
    runs.forEach((r) => {
      const estilo = { font: FONTES[r.f] || "LiberationSans", fontSize: r.s, bold: !!r.b, italics: !!r.i,
        ...(r.u ? { decoration: "underline" } : {}), ...(r.c ? { color: r.c } : {}) };
      // Words with a hyphen ("defendendo-a", process numbers) stay in one piece, or justify opens a gap after the hyphen.
      preencher(r.x, dados).split(/(\S*-\S*)/).forEach((parte) => {
        if (!parte) return;
        texto.push({ text: parte, ...estilo, ...(/\S-\S/.test(parte) ? { noWrap: true } : {}) });
      });
    });
    if (b.num) texto.unshift({ text: b.num + "  ", font: fam, fontSize: principal.s });
    return {
      text: texto, alignment: b.a === "justify" ? "justify" : b.a, lineHeight: lh(b, fam, principal.s),
      leadingIndent: b.fi > 0 ? b.fi : 0,
      margin: [b.il || 0, (b.sb || 0) + (extraTopo || 0), b.ir || 0, b.sa || 0],
    };
  }
  function lh(b, fam, size) {
    if (Array.isArray(b.ls)) return Math.max(0.6, b.ls[1] / (size * (ALTURA[fam] || 1.15)));
    return b.ls || 1;
  }

  // layout: from layout.py; dados: values; fundos: [dataURL page 1, dataURL other pages]; area: {topo, base}
  function documento(layout, dados, fundos, area) {
    const content = [];
    let quebra = false, pagina = 0;
    const topos = layout.topoTexto || [];
    const padrao = recuoPadrao(layout.blocks);
    layout.blocks.map((b) => alinhar(b, padrao)).forEach((b) => {
      if (b.t === "pb") { quebra = true; return; }
      let extra = 0;
      if (b.inicioPagina) {
        pagina++;
        // first text of each page lands where it is in the original (never over the letterhead)
        const alvo = topos[Math.min(pagina, topos.length) - 1];
        if (alvo != null) extra = Math.max(0, alvo - area.topo - (b.sb || 0));
      }
      let node;
      if (b.t === "tbl") {
        node = { columns: b.cols.map((col) => ({ width: "*", stack: col.map((p) => paragrafo(p, dados)) })), columnGap: 10, margin: [0, 6 + extra, 0, 0], unbreakable: true };
      } else node = paragrafo(b, dados, extra);
      if (quebra) { node.pageBreak = "before"; quebra = false; }
      content.push(node);
    });
    const W = layout.page.w, H = layout.page.h;
    return {
      pageSize: { width: W, height: H },
      pageMargins: [layout.margins.l, area.topo, layout.margins.r, H - area.base],
      background: (pagina) => {
        const img = pagina === 1 ? fundos[0] : (fundos[1] || fundos[0]);
        return img ? { image: img, width: W, height: H, absolutePosition: { x: 0, y: 0 } } : null;
      },
      content,
      defaultStyle: { font: "LiberationSans" },
      info: { title: dados.__titulo || "Documento", author: "Rafael Grubert Advocacia" },
    };
  }

  function gerarPdf(layout, dados, fundos, area) {
    pdfMake.fonts = ARQUIVOS_FONTES;
    return new Promise((ok, erro) => {
      try { pdfMake.createPdf(documento(layout, dados, fundos, area)).getBlob(ok); } catch (e) { erro(e); }
    });
  }

  global.PdfModelo = { gerarPdf, documento, preencher };
})(window);
