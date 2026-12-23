// A person in the first-person view: a real 3D body in a suit (recoloured per person) with animations for
// standing, walking and sitting, and a head with volume built from the cut-out photo.
// Body and animations: Microsoft Rocketbox (MIT licence, see a3d/LICENCAS.txt).
const T = window.THREE;
const ALTURA_CABECA = 0.285;   // chin to top, metres
const QUEIXO = 1.492;          // where the chin sits when standing: on the collar, no neck
let modelo = null, texturas = null;

export async function carregarPessoa(anisotropia) {
  const tl = new T.TextureLoader();
  const tex = (f, cor) => new Promise((ok, erro) => tl.load("a3d/" + f, (t) => { t.flipY = false; if (cor) t.encoding = T.sRGBEncoding; t.anisotropy = anisotropia || 4; ok(t); }, undefined, erro));
  const [glb, cor, mascara, normal] = await Promise.all([new T.GLTFLoader().loadAsync("a3d/corpo.glb"), tex("terno.jpg", true), tex("terno-mascara.png"), tex("terno-n.jpg")]);
  modelo = glb; texturas = { cor, mascara, normal };
}

const linear = (c) => new T.Color(c).convertSRGBToLinear();
// Suit cloth, tie and hands take each person's colours; shirt and shoes stay as they are.
function materialCorpo(v, pele) {
  const terno = linear(v.roupa); terno.r += 0.007; terno.g += 0.008; terno.b += 0.0105; // pure black would hide the folds
  const u = { mascara: { value: texturas.mascara }, cTerno: { value: terno }, cGravata: { value: linear(v.gravata).addScalar(0.008) }, cPele: { value: linear(pele) } };
  const m = new T.MeshStandardMaterial({ map: texturas.cor, normalMap: texturas.normal, normalScale: new T.Vector2(0.9, 0.9), roughness: 0.8, metalness: 0, skinning: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = "uniform sampler2D mascara; uniform vec3 cTerno, cGravata, cPele;\n" + s.fragmentShader
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec3 mk = texture2D(mascara, vUv).rgb; vec3 rel = diffuseColor.rgb / 0.2158; // mid grey = the chosen colour
        diffuseColor.rgb = mix(diffuseColor.rgb, cTerno * rel, mk.r); diffuseColor.rgb = mix(diffuseColor.rgb, cGravata * rel * 0.5, mk.g); diffuseColor.rgb = mix(diffuseColor.rgb, cPele * rel, mk.b);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.5, max(mk.g, mk.b)); if (mk.r + mk.g + mk.b < 0.1 && rel.r < 0.35) roughnessFactor = 0.32;");
  };
  return m;
}

// ---------- head ----------
const suave = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// People without a photo: the drawn face, trimmed to a head shape.
function cabecaDesenhada(rosto, v) {
  const c = document.createElement("canvas"); c.width = 210; c.height = 270; const g = c.getContext("2d");
  if (v.cabelo !== "careca") { g.fillStyle = v.cabelo; g.beginPath(); g.ellipse(105, 118, 101, 114, 0, Math.PI, 0); g.fill(); }
  g.save(); g.beginPath(); g.ellipse(105, 140, 92, 126, 0, 0, Math.PI * 2); g.clip(); g.drawImage(rosto, 6, 10, 198, 256); g.restore();
  return c;
}
// Reads the outline of the cut-out, row by row, and wraps the picture around a head with depth.
function criarCabeca(foto, pele) {
  const w = foto.width, h = foto.height, d = foto.getContext("2d").getImageData(0, 0, w, h).data;
  const N = 72, linhas = []; let y0 = h, y1 = 0;
  const faixa = (y) => { let l = -1, r = -1; for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 140) { if (l < 0) l = x; r = x; } return l < 0 ? null : [l, r + 1]; };
  const todas = []; for (let y = 0; y < h; y++) { const f = faixa(y); todas.push(f); if (f) { if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  const alt = y1 - y0 + 1, esc = ALTURA_CABECA / alt;
  // smoothed left/right edges
  const borda = (v) => { const yc = y0 + v * (alt - 1), k = Math.max(1, alt * 0.012); let l = 0, r = 0, n = 0; for (let y = Math.round(yc - k); y <= yc + k; y++) { const f = todas[Math.max(y0, Math.min(y1, y))]; if (f) { l += f[0]; r += f[1]; n++; } } return n ? [l / n, r / n] : [w / 2, w / 2]; };
  let larg = 0; for (let i = 0; i <= N; i++) { const q = i / N, v = q * 0.4 + (0.5 - 0.5 * Math.cos(q * Math.PI)) * 0.6, b = borda(v); linhas.push({ v, l: b[0], r: b[1] }); larg = Math.max(larg, b[1] - b[0]); }
  const meio = linhas.slice(18, 50).reduce((s, q) => s + (q.l + q.r) / 2, 0) / 32, W = larg * esc;
  // --- texture: x = angle around the head (0..1, face in the middle), y = top to chin
  const TW = 1024, TH = 512, tela = document.createElement("canvas"); tela.width = TW; tela.height = TH;
  const g = tela.getContext("2d"), im = g.createImageData(TW, TH), o = im.data;
  const le = (x, y) => { // bilinear, colour only from solid pixels
    x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y)); const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi; let R = 0, G = 0, B = 0, S = 0;
    for (const [a, b, p] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const i = ((yi + b) * w + xi + a) * 4, q = p * d[i + 3]; R += d[i] * q; G += d[i + 1] * q; B += d[i + 2] * q; S += q; }
    return S ? [R / S, G / S, B / S] : null; };
  const media = (v, a, b) => { const q = borda(v), s = [0, 0, 0]; let n = 0; for (let i = 0; i < 12; i++) for (let j = -2; j <= 2; j++) { const c = le(q[0] + (q[1] - q[0]) * (a + (b - a) * i / 11), y0 + v * alt + j); if (c) { s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; n++; } } return n ? s.map((k) => k / n) : [90, 70, 60]; };
  const pl = [1, 3, 5].map((i) => parseInt(pele.slice(i, i + 2), 16));
  const cabelo = media(0.09, 0.3, 0.7), fundo = cabelo.map((c) => c * 0.72), nuca = pl.map((c) => c * 0.86), mis = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
  const difPele = Math.hypot(cabelo[0] - pl[0], cabelo[1] - pl[1], cabelo[2] - pl[2]), careca = difPele < 115 && cabelo[0] > 125;
  let sem = 7; const rnd = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
  const fio = new Float32Array(TW); let ac = 0; for (let x = 0; x < TW; x++) { ac = ac * 0.2 + (rnd() - 0.5); fio[x] = ac; }
  for (let y = 0; y < TH; y++) {
    const v = y / (TH - 1), b = borda(v), cx = (b[0] + b[1]) / 2, hw = (b[1] - b[0]) / 2, py = y0 + v * (alt - 1);
    const ladoE = media(v, 0.05, 0.12), ladoD = media(v, 0.88, 0.95);
    for (let x = 0; x < TW; x++) {
      const a = (x / TW - 0.5) * Math.PI * 2, s = Math.sin(a), frente = Math.cos(a), i = (y * TW + x) * 4;
      const topo = careca ? pl.map((c) => c * 0.95) : fundo, rug = careca ? (rnd() - 0.5) * 4 : (fio[(x + Math.round(Math.sin(v * 9 + x * 0.05) * 2) + TW) % TW] * 9 + (rnd() - 0.5) * 12) * (0.35 + cabelo[0] / 160);
      let atras = mis(topo, nuca, suave(0.7, 0.84, v)).map((c) => c + rug * (careca ? 1 : 1 - suave(0.7, 0.84, v)));
      let cor = atras;
      const t = suave(0.12, -0.5, frente); // 0 = photo, 1 = back of the head
      if (t < 1) { let f = le(cx + s * hw * 0.955, py); const lado = s < 0 ? ladoE : ladoD; const u = suave(0.32, 0.02, frente); f = f ? mis(f, lado, u * 0.75) : lado; cor = mis(f, atras, t); }
      o[i] = cor[0]; o[i + 1] = cor[1]; o[i + 2] = cor[2]; o[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  const tex = new T.CanvasTexture(tela); tex.encoding = T.sRGBEncoding; tex.wrapS = T.RepeatWrapping; tex.anisotropy = 8;
  // --- shape
  const A = 64, pos = [], uv = [], idx = [];
  // depth in front of / behind the ears, relative to the head width, from the top (0) to the chin (1)
  const interp = (tab, v) => { for (let i = 1; i < tab.length; i++) if (v <= tab[i][0]) { const [a, x] = tab[i - 1], [b, y] = tab[i], t = (v - a) / (b - a), k = t * t * (3 - 2 * t); return x + (y - x) * k; } return tab[tab.length - 1][1]; };
  const FR = [[0, 0.01], [0.012, 0.12], [0.04, 0.23], [0.12, 0.38], [0.25, 0.48], [0.45, 0.51], [0.7, 0.53], [0.9, 0.5], [0.97, 0.36], [1, 0.1]], TR = [[0, 0.01], [0.012, 0.16], [0.04, 0.3], [0.12, 0.47], [0.3, 0.62], [0.5, 0.6], [0.7, 0.44], [0.85, 0.34], [1, 0.26]];
  // behind the ears the outline is evened out, so ears and glasses do not leave ridges on the back of the head
  linhas.forEach((q, i) => { let s = 0, n = 0; for (let k = -9; k <= 9; k++) { const o = linhas[Math.max(0, Math.min(N, i + k))]; const p = Math.exp(-k * k / 30); s += (o.r - o.l) * p; n += p; } q.tras = Math.min(1, s / n / Math.max(1, q.r - q.l)); });
  for (const q of linhas) {
    const cx = ((q.l + q.r) / 2 - meio) * esc, hw = (q.r - q.l) / 2 * esc, zf = interp(FR, q.v) * W, zt = interp(TR, q.v) * W;
    for (let j = 0; j <= A; j++) {
      const a = (j / A - 0.5) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      let z = c >= 0 ? zf * Math.pow(c, 0.8) : -zt * Math.pow(-c, 0.85);
      if (c > 0) z += W * (0.075 * Math.exp(-((q.v - 0.61) ** 2) / 0.006 - (s * s) / 0.022) - 0.02 * Math.exp(-((q.v - 0.47) ** 2) / 0.003 - ((Math.abs(s) - 0.42) ** 2) / 0.03));
      // the photo is widest at the ears; behind them the skull is a little narrower
      const larguraAtras = c < 0 ? 1 + (q.tras * 0.92 - 1) * suave(0, 0.35, -c) : 1;
      pos.push(cx + s * hw * larguraAtras, (1 - q.v) * ALTURA_CABECA, z); uv.push(j / A, 1 - q.v);
    }
  }
  const L = A + 1; for (let i = 0; i < N; i++) for (let j = 0; j < A; j++) { const p = i * L + j; idx.push(p, p + L, p + 1, p + 1, p + L, p + L + 1); }
  const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  { const n = geo.attributes.normal; for (let i = 0; i <= N; i++) { const a = i * L, b = a + A; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), k = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / k, y / k, z / k); n.setXYZ(b, x / k, y / k, z / k); } }
  // the photo already has its own light, so it is mostly shown as it is, with a little of the room's light for volume
  const mat = new T.MeshStandardMaterial({ map: tex, color: new T.Color(0.7, 0.7, 0.7), emissive: new T.Color(0.6, 0.53, 0.47), emissiveMap: tex, roughness: 0.72, envMapIntensity: 0.8, toneMapped: false });
  const malha = new T.Mesh(geo, mat); malha.descartar = () => { geo.dispose(); tex.dispose(); mat.dispose(); };
  return malha;
}

// A sleep mask that follows the shape of the head: tall over the eyes, a strap at the back. (The photos have open eyes.)
function mascaraDeDormir(cabeca) {
  const p = cabeca.attributes.position, A = 64, L = A + 1, N = p.count / L - 1, F = 6, pos = [], idx = [], a = new T.Vector3(), b = new T.Vector3();
  const ponto = (v, j) => { const y = (1 - v) * ALTURA_CABECA; let i = 0; while (i < N - 1 && p.getY((i + 1) * L) > y) i++; a.fromBufferAttribute(p, i * L + j); b.fromBufferAttribute(p, (i + 1) * L + j); return a.lerp(b, Math.max(0, Math.min(1, (a.y - y) / (a.y - b.y || 1)))); };
  for (let k = 0; k <= F; k++) for (let j = 0; j <= A; j++) { const c = Math.cos((j / A - 0.5) * Math.PI * 2), meia = 0.03 + 0.07 * suave(0.05, 0.55, c), q = ponto(0.475 + (k / F - 0.5) * 2 * meia, j), r = Math.hypot(q.x, q.z) || 1, f = k === 0 || k === F ? 0.003 : 0.009; pos.push(q.x + q.x / r * f, q.y, q.z + q.z / r * f); }
  for (let k = 0; k < F; k++) for (let j = 0; j < A; j++) { const o = k * L + j; idx.push(o, o + L, o + 1, o + 1, o + L, o + L + 1); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new T.Mesh(g, new T.MeshStandardMaterial({ color: linear("#1f2c55"), roughness: 0.7, side: T.DoubleSide }));
}

// Builds one person facing +z. atualizar(dt, velocidade em m/s, sentado) animates; virar(ang) looks toward the viewer.
export function criarPessoa(v, rosto) {
  const raiz = new T.Group(), corpo = T.SkeletonUtils.clone(modelo.scene); raiz.add(corpo);
  let malha = null; corpo.traverse((o) => { if (o.isSkinnedMesh) malha = o; }); malha.frustumCulled = false;
  const osso = (n) => malha.skeleton.bones.find((b) => b.name.replace(/[^a-z0-9]/gi, "").toLowerCase() === n);
  const ossoCabeca = osso("bip01head");
  const suporte = new T.Group(), giro = new T.Group(); suporte.add(giro);
  // place the head from the standing pose, then let it follow the head bone
  const mixer = new T.AnimationMixer(corpo), acoes = {};
  modelo.animations.forEach((c) => { const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(c.name === "parado" ? 1 : 0); acoes[c.name] = a; });
  mixer.update(0); raiz.updateMatrixWorld(true);
  { const p = new T.Vector3().setFromMatrixPosition(ossoCabeca.matrixWorld); const alvo = new T.Matrix4().makeTranslation(p.x * 0.5, QUEIXO, p.z + 0.035); suporte.matrixAutoUpdate = false; suporte.matrix.copy(ossoCabeca.matrixWorld).invert().multiply(alvo); ossoCabeca.add(suporte); }
  Object.values(acoes).forEach((a) => { a.time = Math.random() * a.getClip().duration; });
  let cabeca = null, mascara = null, dormindo = false;
  function trocar(v, rosto) {
    const pele = (rosto && rosto.pele) || v.pele;
    if (malha.material && malha.material.onBeforeCompile && cabeca) malha.material.dispose();
    malha.material = materialCorpo(v, pele);
    if (cabeca) { giro.remove(cabeca, mascara); cabeca.descartar(); mascara.geometry.dispose(); }
    cabeca = criarCabeca(rosto && rosto.recorte ? rosto : cabecaDesenhada(rosto, v), pele); mascara = mascaraDeDormir(cabeca.geometry); mascara.visible = dormindo; giro.add(cabeca, mascara);
  }
  trocar(v, rosto);
  let andar = 0, sentar = 0, olhar = 0, alvoOlhar = 0;
  function atualizar(dt, vel, sentado) {
    andar += ((vel > 0.05 ? 1 : 0) - andar) * Math.min(1, dt * 9); sentar += ((sentado ? 1 : 0) - sentar) * Math.min(1, dt * 7);
    acoes.sentado.setEffectiveWeight(sentar); acoes.andar.setEffectiveWeight((1 - sentar) * andar); acoes.parado.setEffectiveWeight((1 - sentar) * (1 - andar));
    if (vel > 0.05) acoes.andar.setEffectiveTimeScale(Math.min(1.75, vel / 1.45));
    mixer.update(dt);
    olhar += ((sentado || dormindo ? 0 : alvoOlhar) - olhar) * Math.min(1, dt * 5); giro.rotation.y = olhar;
  }
  function deitar(sim) { // flat on the back, head toward -z, with the sleep mask on
    if (sim === dormindo) return; dormindo = sim; mascara.visible = sim; raiz.rotation.x = sim ? -Math.PI / 2 : 0; raiz.position.y = sim ? 0.71 : 0;
    acoes.parado.setEffectiveTimeScale(sim ? 0.4 : 1); if (sim) { andar = sentar = olhar = alvoOlhar = 0; }
  }
  function virar(ang) { ang = Math.atan2(Math.sin(ang), Math.cos(ang)); alvoOlhar = Math.abs(ang) < 1.9 ? Math.max(-0.6, Math.min(0.6, ang)) : 0; }
  return { grupo: raiz, atualizar, trocar, virar, deitar };
}
