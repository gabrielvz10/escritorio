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

  // The letterhead picture was taken from the original Word page, and in models with an automatic list the
  // list marks ("a)", "b)") stayed printed on it. The PDF writes its own marks, so they showed up twice.
  // Here the leftover marks are erased: only small dark letters, only in the column where the list marks go
  // and only in the area of the page that belongs to the text (never the letterhead itself).
  function zonasDeLista(layout, area) {
    const itens = layout.blocks.filter((b) => b.t === "p" && b.num);
    if (!itens.length) return null;
    const lados = itens.map((b) => {
      const il = b.il || 0, fi = Math.min(0, b.fi || 0);
      return [il + fi - 30, il + Math.max(40, String(b.num).length * 9 + 20)];
    });
    const topos = (layout.topoTexto || []).filter((t) => t != null), resto = topos.slice(1);
    const topo = (t) => Math.max(area.topo, t != null ? t - 4 : 0);
    return {
      x0: layout.margins.l + Math.min(...lados.map((l) => l[0])), x1: layout.margins.l + Math.max(...lados.map((l) => l[1])),
      // the picture of page 1 and the one used for all the other pages
      topos: [topo(topos[0]), topo(resto.length ? Math.min(...resto) : null)], base: area.base,
    };
  }
  // px: RGBA bytes of the picture; esc: pixels per point. Returns how many marks were erased.
  function apagarMarcas(px, larg, alt, esc, x0, y0, x1, y1) {
    const X0 = Math.max(0, Math.floor(x0 * esc)), X1 = Math.min(larg, Math.ceil(x1 * esc));
    const Y0 = Math.max(0, Math.floor(y0 * esc)), Y1 = Math.min(alt, Math.ceil(y1 * esc));
    const w = X1 - X0, h = Y1 - Y0;
    if (w <= 0 || h <= 0) return 0;
    const escuro = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = ((y + Y0) * larg + x + X0) * 4, a = Math.max(px[p], px[p + 1], px[p + 2]), b = Math.min(px[p], px[p + 1], px[p + 2]);
      if (a < 150 && a - b < 50) escuro[y * w + x] = 1;
    }
    const folga = Math.max(8, Math.ceil(2 * esc)), caixas = []; // 8 px: the picture blurs up to there around a letter
    for (let i = 0; i < escuro.length; i++) {
      if (escuro[i] !== 1) continue;
      let ax = w, ay = h, bx = 0, by = 0; const fila = [i]; escuro[i] = 2;
      while (fila.length) {
        const q = fila.pop(), x = q % w, y = (q - x) / w;
        if (x < ax) ax = x; if (x > bx) bx = x; if (y < ay) ay = y; if (y > by) by = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && escuro[ny * w + nx] === 1) { escuro[ny * w + nx] = 2; fila.push(ny * w + nx); }
        }
      }
      // touching the edge of the column means it is part of something bigger (a line, a drawing): leave it alone
      if (ax === 0 || ay === 0 || bx === w - 1 || by === h - 1) continue;
      if (bx - ax > 18 * esc || by - ay > 18 * esc) continue;
      caixas.push([ax + X0 - folga, ay + Y0 - folga, bx + X0 + folga, by + Y0 + folga]);
    }
    // letters of the same mark ("a" and ")") are erased as one box, so one never leaves its edge as "paper" of the other
    for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) {
      const a = caixas[i], b = caixas[j];
      if (a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]) {
        caixas[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
        caixas.splice(j, 1); i = -1; break;
      }
    }
    // filled with the paper colour found on the four sides, the nearest side counting more (keeps a light watermark behind it)
    caixas.forEach(([ax, ay, bx, by]) => {
      ax = Math.max(1, ax); bx = Math.min(larg - 2, bx); ay = Math.max(1, ay); by = Math.min(alt - 2, by);
      for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
        const p = (y * larg + x) * 4;
        const lados = [[y * larg + ax - 1, x - ax + 1], [y * larg + bx + 1, bx - x + 1], [(ay - 1) * larg + x, y - ay + 1], [(by + 1) * larg + x, by - y + 1]];
        let peso = 0; const soma = [0, 0, 0];
        lados.forEach(([q, dist]) => { const k = 1 / (dist * dist); peso += k; for (let c = 0; c < 3; c++) soma[c] += px[q * 4 + c] * k; });
        for (let c = 0; c < 3; c++) px[p + c] = Math.round(soma[c] / peso);
      }
    });
    return caixas.length;
  }
  async function limparFundos(layout, fundos, area) {
    const z = zonasDeLista(layout, area);
    if (!z) return fundos;
    return Promise.all(fundos.map(async (url, i) => {
      if (!url) return url;
      try {
        const img = new Image(); img.src = url; await img.decode();
        const tela = document.createElement("canvas"); tela.width = img.naturalWidth; tela.height = img.naturalHeight;
        const c = tela.getContext("2d", { willReadFrequently: true }); c.drawImage(img, 0, 0);
        const dados = c.getImageData(0, 0, tela.width, tela.height);
        const n = apagarMarcas(dados.data, tela.width, tela.height, tela.width / layout.page.w, z.x0, z.topos[fundos.length === 1 ? 0 : Math.min(i, 1)], z.x1, z.base);
        if (!n) return url;
        c.putImageData(dados, 0, 0);
        return tela.toDataURL("image/jpeg", 0.95);
      } catch (e) { console.error(e); return url; } // never stop the document because of this
    }));
  }

  async function gerarPdf(layout, dados, fundos, area) {
    pdfMake.fonts = ARQUIVOS_FONTES;
    const limpos = await limparFundos(layout, fundos, area);
    return new Promise((ok, erro) => {
      try { pdfMake.createPdf(documento(layout, dados, limpos, area)).getBlob(ok); } catch (e) { erro(e); }
    });
  }

  global.PdfModelo = { gerarPdf, documento, preencher, limparFundos };
})(window);
