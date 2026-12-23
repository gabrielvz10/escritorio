// Cuts the head (hair + face + beard + glasses) out of a photo, with a transparent background.
// Uses Google's free MediaPipe segmenter, loaded only when someone sends a photo.
const VERSAO = "0.10.14";
const BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSAO}/vision_bundle.mjs`;
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSAO}/wasm`;
const MODELO = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite";
// classes of this model: 0 background, 1 hair, 2 body skin, 3 face skin, 4 clothes, 5 others (glasses etc.)

let segmentador = null;
async function carregar() {
  if (segmentador) return segmentador;
  const { ImageSegmenter, FilesetResolver } = await import(BUNDLE);
  const arquivos = await FilesetResolver.forVisionTasks(WASM);
  segmentador = await ImageSegmenter.createFromOptions(arquivos, {
    baseOptions: { modelAssetPath: MODELO, delegate: "CPU" },
    runningMode: "IMAGE", outputCategoryMask: false, outputConfidenceMasks: true,
  });
  return segmentador;
}

// img: a loaded <img>. Returns { canvas (cut-out head, PNG-ready), pele (skin colour hex) }.
export async function recortarCabeca(img) {
  const seg = await carregar();
  const MAX = 512, k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
  const fonte = document.createElement("canvas"); fonte.width = W; fonte.height = H;
  const fg = fonte.getContext("2d", { willReadFrequently: true }); fg.drawImage(img, 0, 0, W, H);
  let cabeca = null, rosto = null, mw = 0, mh = 0;
  seg.segment(fonte, (r) => {
    const m = r.confidenceMasks; mw = m[0].width; mh = m[0].height;
    const cab = m[1].getAsFloat32Array(), face = m[3].getAsFloat32Array(), outros = m[5].getAsFloat32Array();
    cabeca = new Float32Array(mw * mh); rosto = new Float32Array(mw * mh);
    for (let i = 0; i < cabeca.length; i++) { rosto[i] = face[i]; cabeca[i] = Math.min(1, cab[i] + face[i] + outros[i]); }
  });
  if (!cabeca) throw new Error("sem resultado");
  // keep only the biggest blob that contains face skin (drops hands, other people, stray bits)
  const n = mw * mh, rot = new Int32Array(n).fill(-1); let melhor = -1, melhorArea = 0, id = 0;
  for (let i = 0; i < n; i++) {
    if (rot[i] !== -1 || cabeca[i] < 0.5) continue;
    const fila = [i]; rot[i] = id; let area = 0, face = 0;
    while (fila.length) {
      const j = fila.pop(); area++; if (rosto[j] > 0.5) face++;
      const x = j % mw, y = (j / mw) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= mw || b >= mh) continue;
        const q = b * mw + a; if (rot[q] === -1 && cabeca[q] >= 0.5) { rot[q] = id; fila.push(q); }
      }
    }
    if (face > 20 && area > melhorArea) { melhorArea = area; melhor = id; }
    id++;
  }
  if (melhor < 0) throw new Error("sem rosto");
  // grow the kept blob by a couple of pixels so soft edges stay, then cut everything else
  const manter = new Uint8Array(n); for (let i = 0; i < n; i++) if (rot[i] === melhor) manter[i] = 1;
  for (let passo = 0; passo < 2; passo++) { const c = manter.slice(); for (let i = 0; i < n; i++) if (!c[i]) { const x = i % mw, y = (i / mw) | 0; if ((x > 0 && c[i - 1]) || (x < mw - 1 && c[i + 1]) || (y > 0 && c[i - mw]) || (y < mh - 1 && c[i + mw])) manter[i] = 1; } }
  // alpha: smooth step on the confidence, only inside the blob
  const px = fg.getImageData(0, 0, W, H), d = px.data, pele = [];
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const mi = Math.min(mh - 1, (y * mh / H) | 0) * mw + Math.min(mw - 1, (x * mw / W) | 0);
    const c = manter[mi] ? cabeca[mi] : 0, a = Math.max(0, Math.min(1, (c - 0.35) / 0.4)), i = (y * W + x) * 4;
    d[i + 3] = Math.round(a * 255);
    if (a > 0.5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (rosto[mi] > 0.85 && manter[mi]) pele.push([d[i], d[i + 1], d[i + 2], x, y]);
  }
  fg.putImageData(px, 0, 0);
  // crop to the head with a small margin; the picture itself comes from the original photo (sharper), at most 460 px tall
  const mx = Math.round((x1 - x0) * 0.04) + 2, my = Math.round((y1 - y0) * 0.04) + 2;
  x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(W - 1, x1 + mx); y1 = Math.min(H - 1, y1 + my);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, e = Math.min(1 / k, 460 / ch);
  const out = document.createElement("canvas"); out.width = Math.round(cw * e); out.height = Math.round(ch * e);
  const og = out.getContext("2d"); og.imageSmoothingQuality = "high"; og.drawImage(img, x0 / k, y0 / k, cw / k, ch / k, 0, 0, out.width, out.height);
  og.globalCompositeOperation = "destination-in"; og.drawImage(fonte, x0, y0, cw, ch, 0, 0, out.width, out.height); og.globalCompositeOperation = "source-over";
  // skin colour: cheeks only (between eyes and mouth, away from the middle of the face)
  const bochecha = pele.filter(([, , , x, y]) => { const rx = (x - x0) / cw, ry = (y - y0) / ch; return ry > 0.45 && ry < 0.62 && (rx < 0.36 || rx > 0.64); });
  const amostra = bochecha.length > 30 ? bochecha : pele;
  amostra.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
  const m = amostra.length ? amostra[Math.floor(amostra.length * 0.55)].slice(0, 3) : [224, 172, 128];
  return { canvas: out, pele: "#" + m.map((v) => v.toString(16).padStart(2, "0")).join("") };
}

// The cut-out as text to save: WebP where the browser can write it, otherwise PNG, always under the size limit of the rules (300 000).
export function codificar(canvas) {
  const LIMITE = 290000; let c = canvas;
  for (;;) {
    const webp = c.toDataURL("image/webp", 0.92); if (webp.startsWith("data:image/webp") && webp.length < LIMITE) return webp;
    const png = c.toDataURL("image/png"); if (png.length < LIMITE) return png;
    const m = document.createElement("canvas"); m.width = Math.round(c.width * 0.85); m.height = Math.round(c.height * 0.85); const g = m.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, m.width, m.height); c = m;
  }
}
