// The office in 3D for the first-person view: rooms, furniture, light. 1 tile of the map = 1 metre;
// tile (x, y) is the square x..x+1, z = y..y+1. The light on floors, walls and ceiling was computed beforehand (a3d/luz.jpg).
import { W, H, SALAS, piso, MOVEIS, PCS, JANELAS, CADEIRAS, tipoPiso, hash } from "./mapa.js";
const T = window.THREE;
export const ALTO = 2.8, PORTA = 2.2;
const ALTO_TELAO = 4.8; // the big-screen room has a higher ceiling

export async function montarCena(renderer, { semLuz = false } = {}) {
  const cena = new T.Scene(); cena.background = new T.Color("#1a1216");
  const clicaveis = [], telas = {}, leds = [], aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tl = new T.TextureLoader(), esperas = [];
  const espera = (p) => { esperas.push(p); return p; };
  function tex(f, cor, rx = 0, ry = rx) { let t; espera(new Promise((ok, erro) => { t = tl.load("a3d/" + f, ok, undefined, () => erro(new Error(f))); })); if (cor) t.encoding = T.sRGBEncoding; t.anisotropy = aniso; if (rx) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); } return t; }
  const texCanvas = (c) => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = aniso; return t; };
  const lin = (c) => new T.Color(c).convertSRGBToLinear();
  const cache = new Map();
  const mat = (cor, rug = 0.6, met = 0, extra) => { const k = cor + rug + met + (extra ? JSON.stringify(extra) : ""); if (!cache.has(k)) cache.set(k, new T.MeshStandardMaterial({ color: lin(cor), roughness: rug, metalness: met, ...extra })); return cache.get(k); };
  const tela = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); return c; };

  // ---------- light map atlas: floor, ceiling and every wall have their own place in one picture ----------
  const AT = 2048, luzTex = semLuz ? null : tex("luz.jpg", true); if (luzTex) luzTex.flipY = false;
  const comLuz = (m) => { if (luzTex) { m.lightMap = luzTex; m.lightMapIntensity = 2.0; } return m; };
  const uvPiso = (x, z) => [(4 + x * 40) / AT, (4 + z * 40) / AT], uvTeto = (x, z) => [(1630 + x * 10) / AT, (4 + z * 10) / AT];
  const PXM = 38, linha = { x: 4, y: 1096 }, ALT_LINHA = Math.ceil(ALTO * PXM) + 6;
  function lugarParede(larg) { const w = larg * PXM; if (linha.x + w + 4 > AT) { linha.x = 4; linha.y += ALT_LINHA; } const r = { x: linha.x, y: linha.y }; linha.x += w + 6; return r; }
  const linhaT = { x: 1632, y: 676 }, PXT = 20;
  function lugarParedeTelao(larg) { const w = larg * PXT; if (linhaT.x + w + 4 > AT) { linhaT.x = 1632; linhaT.y += 101; } const r = { x: linhaT.x, y: linhaT.y }; linhaT.x += w + 6; return r; }
  const assar = []; // meshes that take part in the light map
  function geoQuads(quads) { // quad: 4 points [x,y,z], 4 uv, 4 uv2, normal
    const p = [], u = [], u2 = [], n = [], ix = []; quads.forEach((q, i) => { for (let k = 0; k < 4; k++) { p.push(...q.p[k]); u.push(...q.u[k]); u2.push(...q.l[k]); n.push(...q.n); } const b = i * 4; ix.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(u, 2)); g.setAttribute("uv2", new T.Float32BufferAttribute(u2, 2)); g.setAttribute("normal", new T.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
  }
  const chaoQuad = (x0, z0, x1, z1, y, k) => ({ p: [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], u: k ? [[x0 / k, -z1 / k], [x1 / k, -z1 / k], [x1 / k, -z0 / k], [x0 / k, -z0 / k]] : [[0, 0], [1, 0], [1, 1], [0, 1]], l: [[x0, z1], [x1, z1], [x1, z0], [x0, z0]].map(([x, z]) => uvPiso(x, z)), n: [0, 1, 0] });

  // floors
  const PISOS = { madeira: ["piso-rafael", 2.4, 0.6], madeira2: ["piso-reuniao", 2.6, 0.62], carpete: ["piso-pcs", 2.2, 0.95], pedra: ["piso-pedra", 3.2, 0.6], cinema: ["piso-telao", 2.2, 0.95] };
  const quadsPiso = {}; const poePiso = (t, ...r) => (quadsPiso[t] = quadsPiso[t] || []).push(chaoQuad(...r, 0, PISOS[t][1]));
  Object.values(SALAS).forEach((s) => poePiso(PISOS[s.piso] ? s.piso : "pedra", s.x0, s.y0, s.x1 + 1, s.y1 + 1));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (piso[y][x] === "porta" || piso[y][x] === "entrada") poePiso("pedra", x, y, x + 1, y + 1);
  Object.entries(quadsPiso).forEach(([t, q]) => { const [f, , rug] = PISOS[t]; const m = new T.Mesh(geoQuads(q), comLuz(new T.MeshStandardMaterial({ map: tex(f + ".jpg", true, 1), roughness: rug, envMapIntensity: 0.2 }))); cena.add(m); assar.push(m); });
  // one invisible sheet for clicks on the floor
  const chao = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshBasicMaterial()); chao.rotation.x = -Math.PI / 2; chao.position.set(W / 2, 0, H / 2); chao.visible = false; chao.updateMatrixWorld(); cena.add(chao); clicaveis.push(chao);

  // ceiling and light panels
  const ST = SALAS.telao, XE = ST.x0, XD = ST.x1 + 1, ZN = ST.y0, ZS = ST.y1 + 1;
  { const teto = (x0, z0, x1, z1) => ({ p: [[x0, ALTO, z0], [x1, ALTO, z0], [x1, ALTO, z1], [x0, ALTO, z1]], u: [[x0 / W, z0 / 27], [x1 / W, z0 / 27], [x1 / W, z1 / 27], [x0 / W, z1 / 27]], l: [uvTeto(x0, z0), uvTeto(x1, z0), uvTeto(x1, z1), uvTeto(x0, z1)], n: [0, -1, 0] });
    const m = new T.Mesh(geoQuads([teto(0, 0, W, ZN), teto(0, ZN, XE, H), teto(XD, ZN, W, H), teto(XE, ZS, XD, H)]), comLuz(new T.MeshStandardMaterial({ map: tex("pincel.jpg", true, 7, 5), color: lin("#c9ab98"), roughness: 0.95, envMapIntensity: 0.25 }))); cena.add(m); assar.push(m);
    const l = (x, z) => [(1632 + (x - XE) * 10) / AT, (580 + (z - ZN) * 10) / AT], y = ALTO_TELAO, qt = { p: [[XE, y, ZN], [XD, y, ZN], [XD, y, ZS], [XE, y, ZS]], u: [[0, 0], [1, 0], [1, 1], [0, 1]], l: [l(XE, ZN), l(XD, ZN), l(XD, ZS), l(XE, ZS)], n: [0, -1, 0] };
    const mt = new T.Mesh(geoQuads([qt]), comLuz(new T.MeshStandardMaterial({ color: lin("#8a6a70"), roughness: 0.95, envMapIntensity: 0.12 }))); cena.add(mt); assar.push(mt); }
  const luzes = [], matLuz = new T.MeshBasicMaterial({ color: new T.Color(3.4, 2.75, 1.95) });
  Object.entries(SALAS).forEach(([id, s]) => { if (id === "telao") return; const w = s.x1 - s.x0 + 1, h = s.y1 - s.y0 + 1, nx = Math.max(1, Math.round(w / 3.6)), ny = Math.max(1, Math.round(h / 3.4));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) luzes.push([s.x0 + (i + 0.5) * w / nx, s.y0 + (j + 0.5) * h / ny]); });
  luzes.forEach(([x, z]) => { const a = new T.Mesh(new T.BoxGeometry(1.26, 0.03, 0.66), mat("#7d5f4c", 0.6)); a.position.set(x, ALTO - 0.012, z); cena.add(a); const p = new T.Mesh(new T.PlaneGeometry(1.2, 0.6), matLuz); p.rotation.x = Math.PI / 2; p.position.set(x, ALTO - 0.03, z); p.userData.luz = true; cena.add(p); });

  const focos = []; [2.2, 6.4, 10.6, 14.8].map((d) => XE + d).forEach((x) => [2.6, 5.2, 7.8].map((d) => ZN + d).forEach((z) => focos.push([x, z])));
  focos.forEach(([x, z]) => { const a = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.05, 20), mat("#2a1d20", 0.6)); a.position.set(x, ALTO_TELAO - 0.02, z); cena.add(a); const p = new T.Mesh(new T.CircleGeometry(0.12, 20), matLuz); p.rotation.x = Math.PI / 2; p.position.set(x, ALTO_TELAO - 0.05, z); p.userData.luz = true; cena.add(p); });

  // walls: one flat piece per straight stretch
  const quadsParede = [], rodapes = [];
  const vazio = (x, y) => y < 0 || y >= H || x < 0 || x >= W || piso[y][x] === null, porta = (x, y) => !vazio(x, y) && (piso[y][x] === "porta" || piso[y][x] === "entrada");
  function parede(x0, z0, x1, z1, n, y0, y1) { // (x0,z0) -> (x1,z1) goes left to right seen from inside the room
    const dentro = piso[Math.floor((z0 + z1) / 2 + n[2] * 0.5)][Math.floor((x0 + x1) / 2 + n[0] * 0.5)] === "telao"; if (dentro && y1 === ALTO) y1 = ALTO_TELAO;
    const larg = Math.hypot(x1 - x0, z1 - z0), a = dentro ? lugarParedeTelao(larg) : lugarParede(larg), px = dentro ? PXT : PXM, topo = dentro ? ALTO_TELAO : ALTO, L = (s, y) => [(a.x + s * px) / AT, (a.y + (topo - y) * px) / AT];
    quadsParede.push({ p: [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], u: [[0, y0 / 2], [larg / 2, y0 / 2], [larg / 2, y1 / 2], [0, y1 / 2]], l: [L(0, y0), L(larg, y0), L(larg, y1), L(0, y1)], n });
    if (y0 === 0) rodapes.push([(x0 + x1) / 2 + n[0] * 0.009, (z0 + z1) / 2 + n[2] * 0.009, n[0] ? 0.018 : larg, n[0] ? larg : 0.018]);
  }
  const corridas = (ate, testa, faz) => { let ini = -1, tipo = 0; for (let i = 0; i <= ate; i++) { const t = i < ate ? testa(i) : 0; if (t !== tipo) { if (tipo) faz(ini, i, tipo); ini = i; tipo = t; } } };
  // kind: 1 = full wall, 2 = side of a doorway, 3 = above a doorway (seen from the room)
  const tipo = (x, y, vx, vy) => vazio(x, y) ? 0 : vazio(vx, vy) ? (porta(x, y) ? 2 : 1) : !porta(x, y) && porta(vx, vy) ? 3 : 0;
  const alturas = { 1: [0, ALTO], 2: [0, PORTA], 3: [PORTA, ALTO] };
  for (let y = 0; y < H; y++) {
    corridas(W, (x) => tipo(x, y, x, y - 1), (a, b, t) => parede(a, y, b, y, [0, 0, 1], ...alturas[t]));
    corridas(W, (x) => (piso[y][x] === "entrada" ? 0 : tipo(x, y, x, y + 1)), (a, b, t) => parede(b, y + 1, a, y + 1, [0, 0, -1], ...alturas[t]));
  }
  for (let x = 0; x < W; x++) {
    corridas(H, (y) => tipo(x, y, x - 1, y), (a, b, t) => parede(x, b, x, a, [1, 0, 0], ...alturas[t]));
    corridas(H, (y) => tipo(x, y, x + 1, y), (a, b, t) => parede(x + 1, a, x + 1, b, [-1, 0, 0], ...alturas[t]));
  }
  const CORES = { rafael: "#87504a", reuniao: "#64757f", pcs: "#62618a", corredor: "#75607a", recepcao: "#6f5d7c", telao: "#7d3f4c", quarto: "#7c97cc" };
  const tabuas = texCanvas(tela(512, 512, (g, w, h) => { g.fillStyle = "#e6e6e6"; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const x = i * 64; g.fillStyle = i % 2 ? "#dcdcdc" : "#ececec"; g.fillRect(x, 0, 64, h); g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(x, 0, 4, h); g.fillStyle = "rgba(255,255,255,.3)"; g.fillRect(x + 4, 0, 3, h); } for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? "rgba(0,0,0,.035)" : "rgba(255,255,255,.05)"; g.fillRect(hash(i, 1) * w, hash(i, 2) * h, 8 + hash(i, 3) * 26, 60 + hash(i, 4) * 180); } })); tabuas.wrapS = tabuas.wrapT = T.RepeatWrapping;
  Object.entries(quadsParede.reduce((o, q) => { const cx = (q.p[0][0] + q.p[1][0]) / 2 + q.n[0] * 0.5, cz = (q.p[0][2] + q.p[1][2]) / 2 + q.n[2] * 0.5, s = piso[Math.floor(cz)][Math.floor(cx)], c = CORES[s] || CORES.corredor; (o[c] = o[c] || []).push(q); return o; }, {})).forEach(([c, q]) => { const m = new T.Mesh(geoQuads(q), comLuz(new T.MeshStandardMaterial({ map: tabuas, color: lin(c), roughness: 0.9, envMapIntensity: 0.2 }))); cena.add(m); assar.push(m); clicaveis.push(m); });

  // ---------- building blocks ----------
  const madeira = new T.MeshStandardMaterial({ map: tex("madeira.jpg", true, 1), roughness: 0.62 }), escura = new T.MeshStandardMaterial({ map: tex("madeira-escura.jpg", true, 1), roughness: 0.5 }), pedraTampo = new T.MeshStandardMaterial({ color: lin("#c08a55"), roughness: 0.55 }), ouro = mat("#c9932f", 0.5, 0.2), preto = mat("#241d20", 0.6), cromo = mat("#a39a94", 0.45, 0.3);
  function caixa(w, h, d, m, x, y, z, clica) { // box with the texture at real-world size
    const g = new T.BoxGeometry(w, h, d), u = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; let a = u.getX(i) * dims[f][0], b = u.getY(i) * dims[f][1]; if (f < 4 ? f > 1 : dims[f][0] > dims[f][1] * 1.4) [a, b] = [b, a]; u.setXY(i, a / 1.4 + x * 0.13, b / 1.4 + z * 0.17); }
    const o = new T.Mesh(g, typeof m === "string" ? mat(m) : m); o.position.set(x, y, z); cena.add(o); if (clica !== undefined) { if (clica) o.userData.pc = clica; clicaveis.push(o); } return o;
  }
  function arredondada(w, h, d, r, m, x, y, z, pai = cena) { // soft-edged box (w x d on the ground, h tall)
    const s = new T.Shape(), a = w / 2 - r, b = d / 2 - r, c = Math.min(r, Math.min(w, d) / 2 - 0.001) * 1; const e = Math.min(r * 0.6, h / 2 - 0.001);
    s.moveTo(-a, -b - c + e); s.lineTo(a, -b - c + e); s.absarc(a, -b, c - e, -Math.PI / 2, 0); s.lineTo(a + c - e, b); s.absarc(a, b, c - e, 0, Math.PI / 2); s.lineTo(-a, b + c - e); s.absarc(-a, b, c - e, Math.PI / 2, Math.PI); s.lineTo(-a - c + e, -b); s.absarc(-a, -b, c - e, Math.PI, Math.PI * 1.5);
    const g = new T.ExtrudeGeometry(s, { depth: h - 2 * e, bevelThickness: e, bevelSize: e, bevelSegments: 3, curveSegments: 5 }); g.translate(0, 0, -(h - 2 * e) / 2); g.rotateX(-Math.PI / 2);
    const o = new T.Mesh(g, typeof m === "string" ? mat(m) : m); o.position.set(x, y, z); pai.add(o); return o;
  }
  const cilindro = (rt, rb, h, m, x, y, z, seg = 20, pai = cena) => { const o = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), typeof m === "string" ? mat(m) : m); o.position.set(x, y, z); pai.add(o); return o; };
  // invisible box that takes the clicks of a detailed model
  const alvo = (w, h, d, x, z, pc) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), chao.material); o.visible = false; o.position.set(x, h / 2, z); o.updateMatrixWorld(); if (pc) o.userData.pc = pc; cena.add(o); clicaveis.push(o); };

  const curva = (pts) => new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
  const tubo = (pai, m, r, ...pts) => { const o = new T.Mesh(new T.TubeGeometry(curva(pts), 10, r, 7), m); pai.add(o); return o; };
  // moulded chair with thin legs (front = +z)
  function cadeiraSimples(x, z, rot, cor, s = 1, estofada) { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; g.scale.setScalar(s); cena.add(g); const m = mat(cor, 0.8), pe = estofada ? madeira : cromo;
    arredondada(0.46, estofada ? 0.1 : 0.05, 0.45, 0.09, m, 0, 0.46, 0, g); const e = arredondada(0.44, estofada ? 0.085 : 0.045, 0.5, 0.09, m, 0, 0.77, -0.235, g); e.rotation.x = Math.PI / 2 + 0.16; if (!estofada) { const j = arredondada(0.3, 0.04, 0.16, 0.05, m, 0, 0.53, -0.21, g); j.rotation.x = Math.PI / 2 + 0.5; }
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b]) => tubo(g, pe, estofada ? 0.022 : 0.013, [a * 0.17, 0.45, b * 0.15], [a * 0.2, 0.2, b * 0.2], [a * 0.215, 0.01, b * 0.225])); if (estofada) [-1, 1].forEach((k) => tubo(g, pe, 0.012, [k * 0.17, 0.44, -0.18], [k * 0.17, 0.52, -0.22], [k * 0.16, 0.62, -0.235])); }
  function poltrona(x, z, rot, cor, s = 1) { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; g.scale.setScalar(s); cena.add(g); const m = mat(cor, 0.85), m2 = mat("#" + new T.Color(cor).multiplyScalar(1.2).getHexString(), 0.85); arredondada(0.8, 0.24, 0.74, 0.08, m, 0, 0.24, 0, g); arredondada(0.54, 0.14, 0.56, 0.07, m2, 0, 0.41, 0.07, g); const e = arredondada(0.76, 0.2, 0.62, 0.1, m, 0, 0.58, -0.3, g); e.rotation.x = Math.PI / 2 + 0.12; [-1, 1].forEach((k) => arredondada(0.17, 0.42, 0.72, 0.08, m, k * 0.34, 0.4, 0.02, g)); [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b]) => cilindro(0.025, 0.018, 0.13, madeira, a * 0.3, 0.065, b * 0.28, 10, g)); }
  function sofa(x, z, w, cor) { const g = new T.Group(); g.position.set(x, 0, z); cena.add(g); const m = mat(cor, 0.85), m2 = mat("#" + new T.Color(cor).multiplyScalar(1.2).getHexString(), 0.85), n = Math.round(w / 0.85), L = (w - 0.4) / n; arredondada(w, 0.24, 0.8, 0.08, m, 0, 0.23, 0, g); const e = arredondada(w - 0.1, 0.22, 0.55, 0.1, m, 0, 0.55, -0.3, g); e.rotation.x = Math.PI / 2 + 0.1; [-1, 1].forEach((k) => arredondada(0.2, 0.46, 0.8, 0.09, m, k * (w / 2 - 0.1), 0.4, 0, g));
    for (let i = 0; i < n; i++) { const cx = (i - (n - 1) / 2) * L; arredondada(L - 0.015, 0.15, 0.6, 0.06, m2, cx, 0.41, 0.09, g); const q = arredondada(L - 0.03, 0.15, 0.36, 0.07, m2, cx, 0.64, -0.17, g); q.rotation.x = Math.PI / 2 + 0.2; } [-1, 1].forEach((k) => [-1, 1].forEach((l) => cilindro(0.03, 0.02, 0.12, madeira, k * (w / 2 - 0.15), 0.06, l * 0.3, 10, g))); }
  // big cartoon leaves
  function folhagem(x, z, y, s, n, sem) { const p = [], ix = [], nn = [], dir = new T.Vector3(), lado = new T.Vector3(); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + hash(sem, i) * 0.8, inc = 0.35 + (i % 3) * 0.32 + hash(i, sem) * 0.15, comp = (0.62 + hash(sem + 3, i) * 0.28) * s, larg = 0.085 * s; dir.set(Math.sin(a), 0, Math.cos(a)); lado.set(dir.z, 0, -dir.x); const b = p.length / 3, S = 7; for (let k = 0; k <= S; k++) { const t = k / S, d = Math.sin(inc) * comp * t + 0.12 * s * t * t, h = Math.cos(inc) * comp * t - 0.32 * s * t * t * Math.sin(inc) * 1.5, w = larg * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), 0.75); [-1, 0, 1].forEach((q) => p.push(x + dir.x * d + lado.x * w * q, y + h + Math.abs(q) * w * 0.35, z + dir.z * d + lado.z * w * q)); if (k < S) for (const q of [0, 1]) { const o = b + k * 3 + q; ix.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); } } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new T.Mesh(g, mat(sem % 2 ? "#6f9a2c" : "#4f8a3c", 0.65, 0, { side: T.DoubleSide })); cena.add(m); return m; }
  function planta(x, z, sem) { const c = sem % 2 ? "#7a4634" : "#8a5038"; cilindro(0.2, 0.145, 0.34, c, x, 0.17, z, 22); cilindro(0.215, 0.215, 0.06, c, x, 0.34, z, 22); cilindro(0.185, 0.185, 0.01, "#2f1f1a", x, 0.368, z, 18); folhagem(x, z, 0.36, 1.05, 11, sem); }
  function vasinho(x, y, z, s = 1) { cilindro(0.055 * s, 0.042 * s, 0.09 * s, "#b9a596", x, y + 0.045 * s, z, 16); folhagem(x, z, y + 0.08 * s, 0.24 * s, 8, 1); }
  // scales of justice
  function balanca(x, y, z) { cilindro(0.075, 0.09, 0.025, ouro, x, y + 0.0125, z); cilindro(0.055, 0.07, 0.02, ouro, x, y + 0.035, z); cilindro(0.009, 0.014, 0.32, ouro, x, y + 0.2, z, 12); const b = cilindro(0.008, 0.008, 0.34, ouro, x, y + 0.35, z, 10); b.rotation.z = Math.PI / 2; const e = new T.Mesh(new T.SphereGeometry(0.02, 14, 10), ouro); e.position.set(x, y + 0.375, z); cena.add(e);
    [-1, 1].forEach((k) => { const px = x + k * 0.165; [0, 1, 2].forEach((i) => { const a = i * 2.094, o = new T.Mesh(new T.TubeGeometry(new T.LineCurve3(new T.Vector3(px, y + 0.35, z), new T.Vector3(px + Math.sin(a) * 0.055, y + 0.19, z + Math.cos(a) * 0.055)), 1, 0.0022, 5), ouro); cena.add(o); }); const p = new T.Mesh(new T.SphereGeometry(0.062, 20, 8, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), new T.MeshStandardMaterial({ color: lin("#c9932f"), roughness: 0.5, metalness: 0.2, side: T.DoubleSide })); p.position.set(px, y + 0.213, z); cena.add(p); }); }
  function quadro(x, y, z, rot, w, h, cena1) { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = rot; cena.add(g); caixaEm(g, w + 0.12, h + 0.12, 0.04, madeira, 0, 0, 0.02); const t = texCanvas(tela(512, 360, cena1)), p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, roughness: 0.8 })); p.position.z = 0.042; g.add(p); }
  function relogio(x, y, z, rot) { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = rot; cena.add(g); const c = cilindro(0.21, 0.21, 0.05, preto, 0, 0, 0.025, 28, g); c.rotation.x = Math.PI / 2; const f = new T.Mesh(new T.CircleGeometry(0.18, 28), new T.MeshStandardMaterial({ map: texCanvas(tela(256, 256, (q) => { q.fillStyle = "#f0e2c6"; q.fillRect(0, 0, 256, 256); q.translate(128, 128); q.fillStyle = "#33241f"; for (let i = 0; i < 12; i++) { q.save(); q.rotate(i * Math.PI / 6); q.fillRect(-5, -112, 10, i % 3 ? 16 : 30); q.restore(); } q.lineCap = "round"; q.strokeStyle = "#33241f"; q.lineWidth = 12; q.beginPath(); q.moveTo(0, 0); q.lineTo(-48, -36); q.stroke(); q.lineWidth = 8; q.beginPath(); q.moveTo(0, 0); q.lineTo(54, -68); q.stroke(); })) })); f.position.z = 0.052; g.add(f); }
  const morros = (g, w, h) => { const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, "#7fa6b8"); k.addColorStop(0.6, "#f0c98a"); g.fillStyle = k; g.fillRect(0, 0, w, h); [["#8a7f8c", 0.5], ["#5f7a5a", 0.65], ["#3f5a3c", 0.82]].forEach(([c, y], i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * y - Math.sin(x * 0.012 * (i + 1) + i * 2) * 34 - Math.sin(x * 0.031 + i) * 10); g.lineTo(w, h); g.fill(); }); };
  rodapes.forEach(([x, z, w, d]) => caixa(w, 0.2, d, madeira, x, 0.1, z));
  // door frames
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (piso[y][x] === "porta") {
    if (vazio(x, y - 1) || vazio(x, y + 1)) { // doorway in a west-east wall crossing
      caixa(1.04, 0.04, 1, madeira, x + 0.5, PORTA - 0.01, y + 0.5);
      [[y - 1, 0.02, -0.03], [y + 1, 0.98, 1.03]].forEach(([v, d, f]) => { if (!vazio(x, v)) return; caixa(1.04, PORTA, 0.04, madeira, x + 0.5, PORTA / 2, y + d); [-1, 1].forEach((k) => caixa(0.03, PORTA + 0.1, 0.1, madeira, x + 0.5 + k * 0.515, (PORTA + 0.1) / 2, y + f)); });
      [-1, 1].forEach((k) => caixa(0.03, 0.1, 1, madeira, x + 0.5 + k * 0.515, PORTA + 0.05, y + 0.5)); continue;
    }
    caixa(1, 0.04, 1.04, madeira, x + 0.5, PORTA - 0.01, y + 0.5);
    if (vazio(x - 1, y)) { caixa(0.04, PORTA, 1.04, madeira, x + 0.02, PORTA / 2, y + 0.5); [-1, 1].forEach((k) => caixa(0.1, PORTA + 0.1, 0.03, madeira, x - 0.03, (PORTA + 0.1) / 2, y + 0.5 + k * 0.515)); }
    if (vazio(x + 1, y)) { caixa(0.04, PORTA, 1.04, madeira, x + 0.98, PORTA / 2, y + 0.5); [-1, 1].forEach((k) => caixa(0.1, PORTA + 0.1, 0.03, madeira, x + 1.03, (PORTA + 0.1) / 2, y + 0.5 + k * 0.515)); }
    [-1, 1].forEach((k) => caixa(1, 0.1, 0.03, madeira, x + 0.5, PORTA + 0.05, y + 0.5 + k * 0.515));
  }
  // street outside: windows (north wall) and glass front door
  const vista = texCanvas(tela(1024, 440, (g, w, h) => { const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, "#5b4a8a"); k.addColorStop(0.45, "#d9765c"); k.addColorStop(0.8, "#f6b45f"); g.fillStyle = k; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(255,214,150,.55)"; g.beginPath(); g.arc(700, 270, 60, 0, 7); g.fill();
    [["#a3525c", 0.55, 58, 5], ["#5e3350", 0.38, 74, 11], ["#38233f", 0.2, 92, 17]].forEach(([c, al, lw, s]) => { for (let x = -10, i = 0; x < w; i++) { const b = lw * (0.6 + hash(i, s) * 0.8), a = h * (al * 0.6 + hash(i, s + 1) * al); g.fillStyle = c; g.fillRect(x, h - a, b, a); if (s > 5) { g.fillStyle = "rgba(255,206,120,.8)"; for (let y = h - a + 12; y < h - 10; y += 20) for (let q = x + 8; q < x + b - 12; q += 17) if (hash(q | 0, y | 0) > 0.55) g.fillRect(q, y, 8, 10); } x += b + 2; } }); })), matVista = new T.MeshBasicMaterial({ map: vista });
  JANELAS.filter((x) => !MOVEIS.some((m) => m.tipo === "estante" && x >= m.x && x < m.x + m.w)).forEach((x, i) => {
    const cx = x + 0.5, L = 1.5, A = 1.35, cy = 1.62;
    const g = new T.PlaneGeometry(L, A), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, (i % 3) * 0.27 + u.getX(k) * 0.42, 0.12 + u.getY(k) * 0.88);
    const v = new T.Mesh(g, matVista); v.position.set(cx, cy, 1.012); v.userData.janela = true; cena.add(v);
    [-1, 0, 1].forEach((k) => caixa(0.05, A + 0.05, 0.05, madeira, cx + k * L / 2, cy, 1.03)); [-1, 1].forEach((k) => caixa(L + 0.05, 0.05, 0.05, madeira, cx, cy + k * A / 2, 1.03)); caixa(L + 0.16, 0.05, 0.18, madeira, cx, cy - A / 2 - 0.03, 1.08);
  });
  { const X = 7, g = new T.PlaneGeometry(2, PORTA), v = new T.Mesh(g, matVista); v.rotation.y = Math.PI; v.position.set(X, PORTA / 2, H - 0.01); cena.add(v); const vm = mat("#dfeaf0", 0.05, 0, { transparent: true, opacity: 0.16 }); caixa(2, PORTA, 0.02, vm, X, PORTA / 2, H - 0.1);
    [-0.97, -0.03, 0.03, 0.97].forEach((x) => caixa(0.05, PORTA, 0.06, preto, X + x, PORTA / 2, H - 0.1)); [0.04, PORTA - 0.03].forEach((y) => caixa(2, 0.08, 0.06, preto, X, y, H - 0.1)); [-0.12, 0.12].forEach((x) => cilindro(0.014, 0.014, 0.6, cromo, X + x, 1.1, H - 0.18)); caixa(2, 0.04, 1, madeira, X, PORTA, H - 0.5); }

  // pictures, TV, whiteboard, signs
  const placa = (t, w, h, x, y, z, rot = 0, rug = 0.7) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, roughness: rug })); p.position.set(x, y, z); p.rotation.y = rot; cena.add(p); return p; };
  [5.35, 7.95].forEach((x, i) => { caixa(0.62, 0.46, 0.025, escura, x, 1.72, 1.014); placa(texCanvas(tela(512, 370, (g, w, h) => { g.fillStyle = "#f6f0e0"; g.fillRect(0, 0, w, h); g.strokeStyle = "#b8923a"; g.lineWidth = 7; g.strokeRect(24, 24, w - 48, h - 48); g.fillStyle = "#26231d"; g.textAlign = "center"; g.font = "600 40px Georgia, serif"; g.fillText(i ? "Certificado" : "Diploma", w / 2, 110); g.fillStyle = "#8b8371"; [160, 190, 220].forEach((y, k) => g.fillRect(110 + k * 22, y, w - 220 - k * 44, 5)); g.fillStyle = "#b0302c"; g.beginPath(); g.arc(w / 2, 285, 28, 0, 7); g.fill(); })), 0.52, 0.36, x, 1.72, 1.029); });
  caixa(2.5, 1.42, 0.05, preto, 20.5, 1.62, 1.03); placa(texCanvas(tela(1024, 576, (g, w, h) => { const k = g.createLinearGradient(0, 0, w, h); k.addColorStop(0, "#0d1424"); k.addColorStop(1, "#1b2a4a"); g.fillStyle = k; g.fillRect(0, 0, w, h); })), 2.44, 1.36, 20.5, 1.62, 1.057, 0, 0.12);
quadro(33, 1.65, 1.0, 0, 1.3, 0.9, morros);
  // the board with today's custody hearings, on the west wall of the computer room
  const QL = 6.4, QA = 1.7, quadroCanvas = tela(2560, 680, () => {}), quadroTex = texCanvas(quadroCanvas);
  function pintarQuadro(lista, aviso) {
    const g = quadroCanvas.getContext("2d"), w = 2560, h = 680, txt = (t, x, y, f, c, max, al = "left") => { g.font = f + ' "IBM Plex Sans", system-ui, sans-serif'; g.fillStyle = c; g.textAlign = al; if (max && g.measureText(t).width > max) { while (t.length > 1 && g.measureText(t + "…").width > max) t = t.slice(0, -1); t = t.trimEnd() + "…"; } g.fillText(t, x, y); };
    g.fillStyle = "#f7f5ef"; g.fillRect(0, 0, w, h); g.textBaseline = "middle";
    txt("Custódias de hoje", 60, 72, "700 78px", "#1d2f5e"); txt(new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }), w - 60, 74, "500 54px", "#5a5f6b", 0, "right"); g.fillStyle = "#c9a227"; g.fillRect(60, 126, w - 120, 6);
    if (!lista || !lista.length) { txt(aviso || "Nenhuma custódia marcada para hoje", w / 2, 400, "500 72px", "#5a5f6b", w - 200, "center"); quadroTex.needsUpdate = true; return; }
    const duas = lista.length > 4, cabe = duas ? 8 : 4, mostra = lista.length > cabe ? lista.slice(0, cabe - 1) : lista, lc = duas ? (w - 200) / 2 : w - 120, FIM = { alvara: ["Alvará", "#1f7a3d"], presa: ["Ficou preso", "#b3261e"] };
    mostra.forEach((c, i) => { // time, name with the state below it, and the result on the right
      const x = 60 + (i >= 4 ? lc + 80 : 0), y = 200 + (i % 4) * 130, [fim, cor] = FIM[c.resultado] || ["Aguardando", "#8a6410"], ff = duas ? "700 46px" : "700 58px", fn = duas ? "600 54px" : "600 64px";
      txt(c.hora || "–", x, y, "700 64px", "#1d2f5e"); txt(fim, x + lc, y, ff, cor, 0, "right"); const resta = lc - 210 - g.measureText(fim).width - 40;
      txt(c.nome, x + 210, c.estado ? y - 22 : y, fn, "#1b1e26", resta); if (c.estado) txt(c.estado, x + 210, y + 32, "500 42px", "#5a5f6b", resta);
      if (i % 4 < 3) { g.fillStyle = "#dcd8cc"; g.fillRect(x, y + 64, lc, 2); }
    });
    if (mostra.length < lista.length) txt("e mais " + (lista.length - mostra.length) + ", veja em Custódias", 60 + lc + 80, 200 + 3 * 130, "600 50px", "#1d2f5e");
    quadroTex.needsUpdate = true;
  }
  { const z = 5.1, y = 1.75; caixa(0.05, QA + 0.12, QL + 0.12, madeira, 28.03, y, z); caixa(0.12, 0.03, QL * 0.6, madeira, 28.09, y - QA / 2 - 0.06, z); const p = new T.Mesh(new T.PlaneGeometry(QL, QA), new T.MeshBasicMaterial({ map: quadroTex, color: lin("#ece6da"), toneMapped: false })); p.position.set(28.06, y, z); p.rotation.y = Math.PI / 2; cena.add(p); }
  quadro(1.0, 1.65, 5.5, Math.PI / 2, 1.2, 0.85, morros); quadro(1.0, 1.65, 19, Math.PI / 2, 1.5, 1.05, morros); relogio(24.5, 2.2, 11.0, 0); relogio(10.5, 2.1, 23.0, Math.PI);
  await Promise.race([document.fonts ? document.fonts.load('600 60px "IBM Plex Sans"') : 0, new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  [["Sala do Dr. Rafael", 7, 11.02, 0], ["Sala de reunião", 20.5, 11.02, 0], ["Computadores", 33, 11.02, 0], ["Recepção", 9, 12.98, Math.PI], ["Dormitório", 35, 12.98, Math.PI], ["Sala do telão", 12.98, 16, -Math.PI / 2], ["Recepção", 14.02, 16, Math.PI / 2]].forEach(([t, x, z, r]) => {
    const lado = Math.round(Math.sin(r)), frente = Math.round(Math.cos(r)); caixa(lado ? 0.02 : 1.5, 0.26, lado ? 1.5 : 0.02, ouro, x, 2.5, z); placa(texCanvas(tela(1024, 164, (g, w, h) => { g.fillStyle = "#16203a"; g.fillRect(0, 0, w, h); g.fillStyle = "#e6c869"; g.font = '600 84px "IBM Plex Sans", system-ui, sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, w / 2, h / 2 + 4); })), 1.46, 0.234, x + lado * 0.012, 2.5, z + frente * 0.012, r, 0.4); });

  // rugs
  const tapete = (x, z, w, d, c, y = 0.012) => { const g = geoQuads([chaoQuad(x, z, x + w, z + d, y)]); const m = new T.Mesh(g, comLuz(new T.MeshStandardMaterial({ map: texCanvas(c), roughness: 0.97, envMapIntensity: 0.1 }))); cena.add(m); return m; };
  const trama = (g, w, h, f = 0.07) => { const im = g.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const x = (i / 4) % w, y = (i / 4 / w) | 0, k = 1 + (Math.random() - 0.5) * f * 2 + ((x + y) % 4 < 2 ? f * 0.5 : -f * 0.5); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } g.putImageData(im, 0, 0); };
  tapete(1, 11.3, 38, 1.4, tela(2048, 76, (g, w, h) => { g.fillStyle = "#7c2b2b"; g.fillRect(0, 0, w, h); g.fillStyle = "#b78f3a"; g.fillRect(0, 6, w, 3); g.fillRect(0, h - 9, w, 3); trama(g, w, h); }));
  const logo = new Image(); espera(new Promise((ok) => { logo.onload = ok; logo.onerror = ok; logo.src = "../logo.png"; }).then(() => {
    const m = MOVEIS.find((q) => q.tipo === "tapete-logo"); if (!m) return;
    tapete(m.x, m.y, m.w, m.h, tela(1536, 1024, (g, w, h) => { g.fillStyle = "#24325c"; g.fillRect(0, 0, w, h); g.strokeStyle = "#dcae4a"; g.lineWidth = 16; g.strokeRect(36, 36, w - 72, h - 72); g.lineWidth = 4; g.strokeRect(62, 62, w - 124, h - 124); if (logo.naturalWidth) { g.imageSmoothingQuality = "high"; g.filter = "brightness(1.35)"; const lw = 1000, lh = lw * logo.naturalHeight / logo.naturalWidth; g.drawImage(logo, (w - lw) / 2, (h - lh) / 2, lw, lh); g.filter = "none"; } trama(g, w, h, 0.05); }));
    // the symbol on the wall behind the reception desk
    caixa(2.0, 1.42, 0.05, madeira, 4, 1.72, 14.03); placa(texCanvas(tela(1024, 720, (g, w, h) => { g.fillStyle = "#1d2949"; g.fillRect(0, 0, w, h); if (logo.naturalWidth) { const lw = 760, lh = lw * logo.naturalHeight / logo.naturalWidth; g.filter = "brightness(1.35)"; g.drawImage(logo, (w - lw) / 2, (h - lh) / 2, lw, lh); g.filter = "none"; } })), 1.86, 1.28, 4, 1.72, 14.058); }));

  // ---------- the big screen ----------
  // idle: the office's symbol and an invitation; live: who is broadcasting
  const TX = (XE + XD) / 2, TL = 6.8, TA = 3.825, TY = 2.5, telaoCanvas = tela(1536, 864, () => {}), telaoTex = texCanvas(telaoCanvas), telaoMat = new T.MeshBasicMaterial({ map: telaoTex, toneMapped: false }); let vivo = null, vivoLinha = "";
  function pintarTelao(nome = vivo, linha = vivoLinha) { // linha = what is going on while there is no picture yet
    vivo = nome; vivoLinha = linha; const g = telaoCanvas.getContext("2d"), w = 1536, h = 864, k = g.createRadialGradient(w / 2, h * 0.4, 40, w / 2, h / 2, 980);
    k.addColorStop(0, nome ? "#5a2330" : "#2b4482"); k.addColorStop(1, nome ? "#170a10" : "#0d1530"); g.fillStyle = k; g.fillRect(0, 0, w, h);
    if (logo.naturalWidth) { const lw = nome ? 330 : 470, lh = lw * logo.naturalHeight / logo.naturalWidth; g.filter = "brightness(1.3)"; g.drawImage(logo, (w - lw) / 2, nome ? 90 : 120, lw, lh); g.filter = "none"; }
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.font = '700 82px "Sora", system-ui, sans-serif';
    if (nome) {
      g.fillText("Audiência ao vivo", w / 2 + 34, 480, w - 200); const m = g.measureText("Audiência ao vivo").width; g.fillStyle = "#ff4d4d"; g.beginPath(); g.arc(w / 2 + 34 - m / 2 - 52, 478, 24, 0, 7); g.fill();
      g.fillStyle = "#f2d9c4"; g.font = '500 50px "IBM Plex Sans", system-ui, sans-serif'; g.fillText(nome + " está transmitindo", w / 2, 590, w - 160); g.fillText(linha, w / 2, 668, w - 160);
    } else { g.fillText("Sala do telão", w / 2, 610); g.fillStyle = "#c9d4ee"; g.font = '500 48px "IBM Plex Sans", system-ui, sans-serif'; g.fillText("Clique aqui para transmitir uma audiência", w / 2, 710); }
    telaoTex.needsUpdate = true;
  }
  pintarTelao(); logo.addEventListener("load", () => pintarTelao());
  // the hearing itself on the screen; other proportions than 16:9 get black bars
  let telaoFace = null, telaoVideo = null, telaoFilme = null, telaoQuadro = -1;
  function videoTelao(v) {
    if (telaoFilme) { telaoFilme.dispose(); telaoFilme = null; } telaoVideo = v;
    if (v) { telaoFilme = new T.Texture(v); telaoFilme.generateMipmaps = false; telaoQuadro = -1; telaoFilme.encoding = T.sRGBEncoding; telaoFilme.minFilter = telaoFilme.magFilter = T.LinearFilter; telaoFilme.anisotropy = aniso; }
    telaoMat.map = telaoTex; telaoFace.scale.set(1, 1, 1);
  }
  function quadroTelao() { // once per frame
    if (!telaoFilme || !telaoVideo.videoWidth || telaoVideo.readyState < 2) return;
    if (telaoVideo.currentTime !== telaoQuadro) { telaoQuadro = telaoVideo.currentTime; telaoFilme.needsUpdate = true; } // read the picture ourselves: the browser may not announce new frames of a video that is out of sight
    const r = telaoVideo.videoWidth / telaoVideo.videoHeight / (TL / TA); telaoMat.map = telaoFilme; telaoFace.scale.set(Math.min(1, r), Math.min(1, 1 / r), 1);
  }
  function montarTelao() {
    const p = new T.Mesh(new T.PlaneGeometry(TL, TA), telaoMat); p.position.set(TX, TY, ZN + 0.09); p.userData.telao = true; cena.add(p); clicaveis.push(p); telaoFace = p;
    const toque = new T.Mesh(new T.BoxGeometry(TL, TA, 0.02), chao.material); toque.visible = false; toque.position.set(TX, TY, ZN + 0.08); toque.updateMatrixWorld(); toque.userData.telao = true; cena.add(toque); clicaveis.push(toque); // the whole screen takes clicks, black bars too
    caixa(TL + 0.22, TA + 0.22, 0.08, preto, TX, TY, ZN + 0.045);
    caixa(7, 0.2, 0.95, escura, TX, 0.1, ZN + 0.48); caixa(7, 0.03, 0.02, ouro, TX, 0.185, ZN + 0.962); alvo(7, 0.25, 1, TX, ZN + 0.5);
    // curtains
    const pano = new T.MeshStandardMaterial({ color: lin("#8a2430"), roughness: 0.9, side: T.DoubleSide });
    [TX - 4.08, TX + 4.08].forEach((x) => { const g = new T.PlaneGeometry(1.15, 4.55, 48, 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(a.getX(i) * 38) * 0.055); g.computeVertexNormals(); const m = new T.Mesh(g, pano); m.position.set(x, 2.3, ZN + 0.17); cena.add(m); });
    const v = cilindro(0.03, 0.03, 9.6, ouro, TX, 4.6, ZN + 0.17, 12); v.rotation.z = Math.PI / 2;
    // padded panels and lamps on the side and back walls
    const painel = mat("#5d2a36", 0.95), brilho = new T.MeshBasicMaterial({ color: new T.Color(2.6, 1.7, 0.95) });
    const naPorta = (x, z, m) => x < TX && [-m, m].some((d) => piso[Math.floor(z + d)][XE - 1] === "porta"); // nothing hangs over the doorway
    [2.2, 4.5, 6.8].map((d) => ZN + d).forEach((z) => [XE + 0.04, XD - 0.04].forEach((x) => { if (naPorta(x, z, 1)) return; arredondada(2.3, 0.07, 1.7, 0.05, painel, x, 2.15, z).rotation.z = Math.PI / 2; }));
    [3.35, 5.65].map((d) => ZN + d).forEach((z) => [XE + 0.08, XD - 0.08].forEach((x) => { if (naPorta(x, z, 0.6)) return;  const l = cilindro(0.055, 0.055, 0.34, brilho, x, 2.5, z, 14); l.userData.luz = true; cilindro(0.075, 0.075, 0.03, ouro, x, 2.32, z, 14); cilindro(0.075, 0.075, 0.03, ouro, x, 2.68, z, 14); }));
  }
  function poltronaTelao(c) { // padded cinema armchair facing the screen (-z)
    const x = c.senta.x + 0.5, z = c.senta.y + 0.5, g = new T.Group(); g.position.set(x, 0, z); cena.add(g); const est = mat("#8a3a40", 0.9), base = mat("#2a1a1e", 0.8);
    arredondada(0.6, 0.3, 0.56, 0.05, base, 0, 0.17, 0.02, g); arredondada(0.58, 0.15, 0.56, 0.07, est, 0, 0.4, 0, g);
    const e = arredondada(0.6, 0.15, 0.78, 0.09, est, 0, 0.8, 0.33, g); e.rotation.x = Math.PI / 2 - 0.12;
    [-1, 1].forEach((k) => { arredondada(0.13, 0.36, 0.6, 0.05, base, k * 0.375, 0.4, 0.04, g); arredondada(0.14, 0.05, 0.58, 0.02, madeira, k * 0.375, 0.6, 0.02, g); });
    const o = new T.Mesh(new T.BoxGeometry(0.9, 1.15, 0.85), chao.material); o.visible = false; o.position.set(x, 0.575, z + 0.06); o.updateMatrixWorld(); o.userData.cadeira = c.n; cena.add(o); clicaveis.push(o);
  }
  montarTelao(); CADEIRAS.forEach(poltronaTelao);

  // ---------- furniture ----------
  // screens show the office's symbol; the picture arrives later, so the canvas is painted again when it does
  const telaCanvas = tela(640, 400, () => {}), fundoTela = texCanvas(telaCanvas);
  function pintarTela() { const g = telaCanvas.getContext("2d"), w = 640, h = 400, k = g.createRadialGradient(w / 2, h * 0.42, 20, w / 2, h / 2, 420); k.addColorStop(0, "#35539a"); k.addColorStop(1, "#121c3a"); g.fillStyle = k; g.fillRect(0, 0, w, h); if (logo.naturalWidth) { const lw = 330, lh = lw * logo.naturalHeight / logo.naturalWidth; g.drawImage(logo, (w - lw) / 2, 58, lw, lh); } g.fillStyle = "rgba(8,12,26,.9)"; g.fillRect(0, h - 36, w, 36); ["#e6b84e", "#d9653f", "#5f9ed8", "#7fae4a"].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.roundRect(14 + i * 34, h - 29, 22, 22, 5); g.fill(); }); fundoTela.needsUpdate = true; }
  pintarTela(); logo.addEventListener("load", pintarTela);
  // chunky laptop, open toward the person
  function monitor(x, z, sul, y, pc) {
    const g = new T.Group(); g.position.set(x, y, z + (sul ? 0.12 : -0.12)); g.rotation.y = sul ? 0 : Math.PI; cena.add(g); const claro = mat("#cbbfb0", 0.6), tecla = mat("#8f8378", 0.7);
    arredondada(0.58, 0.04, 0.4, 0.025, claro, 0, 0.02, 0.13, g); for (let l = 0; l < 4; l++) for (let c = 0; c < 11; c++) caixaEm(g, 0.036, 0.012, 0.034, tecla, -0.215 + c * 0.043, 0.044, 0.03 + l * 0.044); caixaEm(g, 0.15, 0.004, 0.085, tecla, 0, 0.041, 0.265);
    const t = new T.Group(); t.position.set(0, 0.04, -0.07); t.rotation.x = -0.2; g.add(t); const tampa = arredondada(0.58, 0.035, 0.41, 0.025, claro, 0, 0.205, -0.018, t); tampa.rotation.x = Math.PI / 2; caixaEm(t, 0.53, 0.35, 0.004, preto, 0, 0.21, 0.0015);
    const m = new T.MeshBasicMaterial({ map: fundoTela, color: 0x0a0c10 }), f = new T.Mesh(new T.PlaneGeometry(0.5, 0.3125), m); f.position.set(0, 0.21, 0.0055); t.add(f); if (pc) { f.userData.pc = pc; clicaveis.push(f); telas[pc] = m; } else m.color.setScalar(0.9);
    arredondada(0.065, 0.032, 0.1, 0.025, claro, 0.38, 0.016, 0.17, g);
  }
  function cadeiraEscritorio(x, z, rot, cor = "#3a3238", chefe) { // the back is at local +z
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; cena.add(g);
    const tec = mat(cor, 0.85);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3, b = new T.Mesh(new T.BoxGeometry(0.045, 0.03, 0.29), preto); b.position.set(Math.sin(a) * 0.15, 0.085, Math.cos(a) * 0.15); b.rotation.y = a; g.add(b); const r = cilindro(0.028, 0.028, 0.045, preto, Math.sin(a) * 0.29, 0.028, Math.cos(a) * 0.29, 12, g); r.rotation.z = Math.PI / 2; r.rotation.y = a; }
    cilindro(0.028, 0.034, 0.32, cromo, 0, 0.25, 0, 14, g); arredondada(0.5, 0.085, 0.48, 0.1, tec, 0, 0.45, 0, g);
    const enc = arredondada(chefe ? 0.54 : 0.46, chefe ? 0.12 : 0.07, chefe ? 0.8 : 0.56, 0.1, tec, 0, chefe ? 0.93 : 0.82, 0.25, g); enc.rotation.x = Math.PI / 2 - 0.12; caixaEm(g, 0.06, 0.34, 0.025, preto, 0, 0.56, 0.27);
    [-1, 1].forEach((k) => { caixaEm(g, 0.03, 0.2, 0.04, preto, k * 0.275, 0.55, 0.03); arredondada(0.07, 0.03, 0.25, 0.02, preto, k * 0.275, 0.66, 0, g); });
  }
  function caixaEm(pai, w, h, d, m, x, y, z) { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); pai.add(o); }
  function estante(m) { const x = m.x + m.w / 2, z = 1.19, w = m.w - 0.1, h = 2.15, d = 0.34; caixa(w, h, 0.02, escura, x, h / 2, 1.03); [-1, 1].forEach((k) => caixa(0.04, h, d, escura, x + k * (w / 2 - 0.02), h / 2, z)); if (m.w > 2) caixa(0.03, h, d, escura, x, h / 2, z);
    const cores = ["#5b1e1e", "#1f2f55", "#23402c", "#6b4a22", "#2a2a2e", "#7a2f25", "#3b3f5e"], livros = {};
    for (let p = 0; p < 6; p++) { const y = 0.05 + p * 0.415; caixa(w, 0.03, d, escura, x, y, z); if (p === 5) break;
      for (let lado = 0; lado < (m.w > 2 ? 2 : 1); lado++) { const L = m.w > 2 ? w / 2 : w, ini = x - w / 2 + lado * L + 0.05; let q = ini, c = Math.floor(hash(m.x + p, lado * 7) * 7), resto = 0, alt = 0; const fim = ini + L - 0.1 - hash(p, m.x + lado) * 0.25;
        while (q < fim) { if (resto-- <= 0) { c = Math.floor(hash(Math.round(q * 90), p) * 7); resto = 3 + Math.floor(hash(p, Math.round(q * 70)) * 8); alt = 0.24 + hash(Math.round(q * 50), p + 3) * 0.09; } const e = 0.034 + hash(c, resto) * 0.016; (livros[c] = livros[c] || []).push([q + e / 2, y + 0.015 + alt / 2, z - 0.02, e - 0.003, alt, 0.21]); q += e; } } }
    Object.entries(livros).forEach(([c, l]) => { const t = texCanvas(tela(64, 256, (g) => { g.fillStyle = cores[c]; g.fillRect(0, 0, 64, 256); const s = g.createLinearGradient(0, 0, 64, 0); s.addColorStop(0, "rgba(0,0,0,.45)"); s.addColorStop(0.4, "rgba(255,255,255,.12)"); s.addColorStop(1, "rgba(0,0,0,.45)"); g.fillStyle = s; g.fillRect(0, 0, 64, 256); g.fillStyle = "#c8a24a"; [22, 30, 96, 214, 222].forEach((y) => g.fillRect(0, y, 64, 3)); g.fillRect(16, 52, 32, 4); g.fillRect(12, 64, 40, 4); }));
      const mm = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ map: t, roughness: 0.6 }), l.length), M = new T.Matrix4(); l.forEach(([a, b, cc, e, f, g], i) => mm.setMatrixAt(i, M.makeScale(e, f, g).setPosition(a, b, cc))); mm.userData.livro = true; cena.add(mm); });
    alvo(m.w, 2.15, 0.4, x, 1.2);
  }
  // beds: head on the south wall. The blanket has two shapes: flat, and with someone under it.
  const cobertores = {}, COLCHAO = 0.56;
  function cobertor(x, z0, comp, cheio) {
    const p = [], ix = [], NX = 28, NZ = 26, perfil = [[0, 0.4], [0.13, 0.42], [0.32, 0.34], [0.6, 0.34], [0.8, 0.34], [1, 0.27]], alt = (t) => { for (let i = 1; i < perfil.length; i++) if (t <= perfil[i][0]) { const [a, u] = perfil[i - 1], [b, w] = perfil[i], k = (t - a) / (b - a); return u + (w - u) * k * k * (3 - 2 * k); } return 0.33; };
    for (let k = 0; k <= NZ; k++) for (let i = 0; i <= NX; i++) { const s = (i / NX * 2 - 1) * 0.72, a = Math.abs(s), t = Math.min(1, Math.max(0, (k - 1) / (NZ - 2))), dobra = Math.sin(t * 17 + s * 5) * 0.006; let q = s, y = COLCHAO + 0.025 + dobra; if (a > 0.47) { q = Math.sign(s) * (0.485 + dobra); y -= (a - 0.47) * 1.05; } else if (cheio && k > 0 && k < NZ) y += alt(t) * Math.exp(-Math.pow(a / 0.4, 4.5)); /* first and last rows close the ends */ p.push(x + q, y, z0 + t * comp); }
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const o = k * (NX + 1) + i; ix.push(o, o + NX + 1, o + 1, o + 1, o + NX + 1, o + NX + 2); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const o = new T.Mesh(g, mat("#4163a8", 0.9, 0, { side: T.DoubleSide })); o.visible = !cheio; cena.add(o); return o;
  }
  function cama(m) {
    const x = m.x + 0.5, z = m.y + 1; caixa(1.0, 0.26, 1.94, madeira, x, 0.25, z); caixa(1.06, 1.05, 0.06, madeira, x, 0.525, m.y + 1.965); caixa(1.06, 0.5, 0.05, madeira, x, 0.25, m.y + 0.03);
    arredondada(0.94, 0.2, 1.86, 0.06, "#e9e2d6", x, COLCHAO - 0.1, z); arredondada(0.7, 0.13, 0.4, 0.06, "#f4efe6", x, COLCHAO + 0.055, m.y + 1.7);
    cobertores[m.n] = [cobertor(x, m.y + 0.06, 1.28, false), cobertor(x, m.y + 0.06, 1.28, true)];
    const o = new T.Mesh(new T.BoxGeometry(1.06, 0.95, 2), chao.material); o.visible = false; o.position.set(x, 0.475, z); o.updateMatrixWorld(); o.userData.cama = m.n; cena.add(o); clicaveis.push(o, ...cobertores[m.n]); cobertores[m.n].forEach((c) => { c.userData.cama = m.n; });
  }
  const cobrir = (n, sim) => { const [liso, cheio] = cobertores[n]; liso.visible = !sim; cheio.visible = sim; };
  const ROT = { baixo: 0, cima: Math.PI, esq: -Math.PI / 2, dir: Math.PI / 2 }; // where the back of the chair is
  const naSala = (m) => tipoPiso(m.x, m.y);
  let np = 0;
  MOVEIS.forEach((m) => {
    const cx = m.x + m.w / 2, cz = m.y + m.h / 2;
    switch (m.tipo) {
      case "tapete": tapete(m.x, m.y, m.w, m.h, tela(1536, 960, (g, w, h) => { g.fillStyle = "#5d1f22"; g.fillRect(0, 0, w, h); const faixa = (o, l, c) => { g.strokeStyle = c; g.lineWidth = l; g.strokeRect(o, o, w - 2 * o, h - 2 * o); }; faixa(20, 16, "#1c2747"); faixa(62, 52, "#26335a"); faixa(36, 4, "#c4a25a"); faixa(92, 4, "#c4a25a");
        g.fillStyle = "#c4a25a"; const flor = (x, y, r) => { for (let i = 0; i < 8; i++) { g.save(); g.translate(x, y); g.rotate(i * Math.PI / 4); g.beginPath(); g.ellipse(0, r * 0.62, r * 0.16, r * 0.38, 0, 0, 7); g.fill(); g.restore(); } g.beginPath(); g.arc(x, y, r * 0.18, 0, 7); g.fill(); };
        for (let x = 62; x <= w - 62; x += (w - 124) / 18) { flor(x, 62, 17); flor(x, h - 62, 17); } for (let y = 62; y <= h - 62; y += (h - 124) / 11) { flor(62, y, 17); flor(w - 62, y, 17); }
        g.globalAlpha = 0.35; for (let y = 160; y < h - 120; y += 80) for (let x = 160 + ((y / 80) % 2) * 60; x < w - 120; x += 120) flor(x, y, 22); g.globalAlpha = 1; g.fillStyle = "#26335a"; g.beginPath(); g.ellipse(w / 2, h / 2, 300, 200, 0, 0, 7); g.fill(); g.strokeStyle = "#c4a25a"; g.lineWidth = 6; g.stroke(); g.lineWidth = 3; g.beginPath(); g.ellipse(w / 2, h / 2, 270, 172, 0, 0, 7); g.stroke(); g.fillStyle = "#c4a25a"; flor(w / 2, h / 2, 88); for (let i = 0; i < 12; i++) flor(w / 2 + Math.cos(i * Math.PI / 6) * 205, h / 2 + Math.sin(i * Math.PI / 6) * 122, 24); trama(g, w, h, 0.08); })); break;
      case "capacho": tapete(m.x + 0.1, m.y + 0.15, m.w - 0.2, 0.75, tela(512, 200, (g, w, h) => { g.fillStyle = "#3a3531"; g.fillRect(0, 0, w, h); trama(g, w, h, 0.18); })); break;
      case "mesa":
        if (m.pc) { arredondada(1.96, 0.055, 0.94, 0.03, madeira, cx, 0.762, cz - 0.02); [-1, 1].forEach((k) => { caixa(0.46, 0.7, 0.8, "#6d655f", cx + k * 0.7, 0.385, cz - 0.04); for (let i = 0; i < 3; i++) { caixa(0.4, 0.2, 0.012, "#7d746d", cx + k * 0.7, 0.155 + i * 0.225, cz + 0.365); caixa(0.13, 0.018, 0.022, preto, cx + k * 0.7, 0.19 + i * 0.225, cz + 0.378); } }); caixa(0.95, 0.5, 0.03, "#5b544f", cx, 0.47, cz - 0.4); alvo(m.w, 0.8, 0.95, cx, cz, m.pc); monitor(cx, m.y + 0.36, true, 0.79, m.pc); caixa(0.21, 0.005, 0.297, "#efe0c4", cx - 0.62, 0.795, cz + 0.12).rotation.y = 0.12; cilindro(0.04, 0.036, 0.095, ["#e8e4da", "#27406e", "#8b2f2c", "#3a3d42"][m.pc - 1], cx + 0.66, 0.84, cz - 0.05); if (m.pc % 2) vasinho(cx - 0.78, 0.79, cz - 0.25); }
        else {
          const grande = m.h === 2, md = escura; arredondada(m.w - 0.05, 0.05, m.h - (grande ? 0.25 : 0.08), 0.05, md, cx, 0.755, cz); alvo(m.w, 0.78, m.h, cx, cz);
          md.map.repeat.set(1, 1);
          if (grande) [-1, 1].forEach((k) => { caixa(0.12, 0.7, 1.1, md, cx + k * (m.w / 2 - 1.1), 0.38, cz); caixa(0.5, 0.04, 1.3, md, cx + k * (m.w / 2 - 1.1), 0.02, cz); });
          else { [-1, 1].forEach((k) => { caixa(0.62, 0.72, 0.82, md, cx + k * (m.w / 2 - 0.4), 0.36, cz); for (let i = 0; i < 3; i++) { caixa(0.54, 0.2, 0.012, md, cx + k * (m.w / 2 - 0.4), 0.14 + i * 0.225, cz - 0.415); caixa(0.14, 0.014, 0.02, ouro, cx + k * (m.w / 2 - 0.4), 0.16 + i * 0.225, cz - 0.43); } }); caixa(m.w - 1.3, 0.5, 0.03, md, cx, 0.46, cz + 0.36); caixa(m.w - 0.3, 0.012, 0.008, ouro, cx, 0.7, cz + 0.418); }
          (m.monitor || []).forEach((mx) => monitor(mx + 0.5, m.y + 0.6, false, 0.792));
          if (!grande) { caixa(0.32, 0.03, 0.24, "#7a2a26", cx + 0.7, 0.795, cz + 0.05).rotation.y = 0.2; vasinho(cx - 1.6, 0.78, cz + 0.12); balanca(cx + 1.35, 0.78, cz + 0.14); caixa(1.05, 0.012, 0.52, "#1e1b19", cx, 0.786, cz - 0.17);  }
          else { [-2, 0, 2].forEach((k) => [-1, 1].forEach((l) => { const f = caixa(0.21, 0.004, 0.297, "#efe0c4", cx + k + 0.05, 0.783, cz + l * 0.52); f.rotation.y = k * 0.05 + l * 0.06; const c = cilindro(0.005, 0.005, 0.14, "#20345f", cx + k + 0.24, 0.786, cz + l * 0.5, 8); c.rotation.x = Math.PI / 2; })); vasinho(cx - 1, 0.78, cz, 1.3); vasinho(cx + 1, 0.78, cz, 1.3); monitor(cx + 2, cz + 0.3, true, 0.78); }
        } break;
      case "cadeira": { const s = naSala(m), b = ROT[m.costas || "baixo"]; if (s === "madeira") poltrona(cx, cz, b + Math.PI, "#6b3a2a", 0.88); else if (s === "madeira2") cadeiraSimples(cx, cz, b + Math.PI, "#5a3a34", 1.05, true); else cadeiraEscritorio(cx, cz, b); alvo(0.6, 0.9, 0.6, cx, cz); break; }
      case "cadeira-chefe": cadeiraEscritorio(cx, cz, Math.PI, "#5a2d22", true); alvo(0.8, 1.0, 0.8, cx, cz); break;
      case "cadeira-pc": cadeiraEscritorio(cx, cz + 0.04, 0, "#3b4468"); break;
      case "estante": estante(m); break;
      case "planta": { planta(cx, cz, np++); alvo(0.6, 1.1, 0.6, cx, cz); break; }
      case "servidor": { const x = m.x + 0.6, z = m.y + 1; caixa(0.7, 2.05, 1.6, "#17191d", x, 1.025, z); for (let i = 0; i < 11; i++) { caixa(0.02, 0.13, 1.4, i % 3 === 2 ? "#0c0d10" : "#262a31", x - 0.355, 0.2 + i * 0.165, z); for (let j = 0; j < 3; j++) { const lm = new T.MeshBasicMaterial({ color: "#1d3b2a" }), l = new T.Mesh(new T.BoxGeometry(0.006, 0.012, 0.022), lm); l.position.set(x - 0.368, 0.2 + i * 0.165, z + 0.45 + j * 0.05); cena.add(l); leds.push({ m: lm, k: i * 3 + j, cor: j ? "#5fb3ff" : "#59e08a" }); } } alvo(0.8, 2, 1.8, x, z); break; }
      case "bebedouro": { arredondada(0.32, 0.98, 0.34, 0.03, "#a99c92", cx, 0.49, cz); caixa(0.012, 0.2, 0.2, "#2c2f35", cx - 0.162, 0.78, cz); cilindro(0.135, 0.135, 0.34, mat("#8cc6ea", 0.08, 0, { transparent: true, opacity: 0.55 }), cx, 1.2, cz, 28); cilindro(0.05, 0.135, 0.07, mat("#8cc6ea", 0.08, 0, { transparent: true, opacity: 0.55 }), cx, 1.0, cz, 28); alvo(0.4, 1.35, 0.4, cx, cz); break; }
      case "balcao": caixa(m.w, 1.04, 0.5, escura, cx, 0.52, cz + 0.12); caixa(m.w - 0.06, 0.09, 0.44, preto, cx, 0.045, cz + 0.12); for (let i = 1; i < m.w * 2; i++) caixa(0.008, 0.9, 0.006, preto, m.x + i / 2, 0.58, cz + 0.371); caixa(m.w, 0.014, 0.008, ouro, cx, 0.93, cz + 0.374); arredondada(m.w + 0.08, 0.05, 0.66, 0.03, pedraTampo, cx, 1.065, cz + 0.12); arredondada(m.w - 0.1, 0.04, 0.72, 0.02, escura, cx, 0.74, cz - 0.49); [-1, 1].forEach((k) => caixa(0.04, 0.72, 0.68, escura, cx + k * (m.w / 2 - 0.09), 0.36, cz - 0.48)); alvo(m.w, 1.1, 0.9, cx, cz); (m.monitor || []).forEach((mx) => monitor(mx + 0.5, cz - 0.36, false, 0.76)); vasinho(m.x + m.w - 0.35, 1.09, cz + 0.12, 1.3); break;
      case "cama": cama(m); break;
      case "criado-mudo": { const z = m.y + 0.72; arredondada(0.46, 0.5, 0.42, 0.02, madeira, cx, 0.25, z); caixa(0.38, 0.16, 0.012, escura, cx, 0.36, z - 0.215); caixa(0.08, 0.015, 0.02, ouro, cx, 0.36, z - 0.228); cilindro(0.06, 0.07, 0.02, ouro, cx, 0.51, z); cilindro(0.012, 0.012, 0.2, ouro, cx, 0.61, z, 10); const c = cilindro(0.075, 0.125, 0.17, new T.MeshBasicMaterial({ color: new T.Color(1.5, 1.05, 0.6) }), cx, 0.77, z, 24); c.userData.luz = true; alvo(0.5, 0.9, 0.5, cx, z); break; }
      case "sofa": { sofa(cx, m.y + 0.5, Math.min(m.w - 0.15, 3.1), "#33497a"); alvo(m.w, 0.75, 0.9, cx, cz); break; }
      case "sofa-lado": [0.5, 1.5].forEach((d) => poltrona(m.x + 0.5, m.y + d, -Math.PI / 2, "#33497a", 0.98)); alvo(0.9, 0.9, m.h, cx, cz); break;
    }
  });

  await Promise.all(esperas);

  // a little directional light for shape; everything else is lit by the room itself (reflections captured below)
  const sol = new T.DirectionalLight(0xffd3a0, 0.55); sol.position.set(0.35, 1, 0.55); cena.add(sol);
  // one draw per material: joins every fixed piece that nobody clicks and that never changes
  { const grupos = new Map(), v = new T.Vector3(), NM = new T.Matrix3(), fica = new Set([...assar, ...clicaveis.filter((o) => o.material === chao.material || Object.values(telas).includes(o.material)), ...leds.map((l) => l.m)]); cena.updateMatrixWorld(true);
    const lista = []; cena.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && !fica.has(o) && !fica.has(o.material) && !o.material.lightMap && !o.material.transparent && !o.userData.pc && !clicaveis.includes(o)) lista.push(o); });
    lista.forEach((o) => { const k = o.material.uuid; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(o); });
    grupos.forEach((l) => { if (l.length < 2) return; const p = [], n = [], u = []; l.forEach((o) => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, a = g.attributes; NM.getNormalMatrix(o.matrixWorld); for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld); p.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(NM).normalize(); n.push(v.x, v.y, v.z); a.uv ? u.push(a.uv.getX(i), a.uv.getY(i)) : u.push(0, 0); } o.parent.remove(o); });
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(u, 2)); const m = new T.Mesh(g, l[0].material); m.userData = l[0].userData; cena.add(m); }); }
  function refletir() { const fora = []; cena.traverse((o) => { if (o.isMesh && o.visible && o.material.transparent) { fora.push(o); o.visible = false; } }); // see-through things cannot be captured
    const p = new T.PMREMGenerator(renderer); cena.position.set(-7, -1.5, -19.5); cena.updateMatrixWorld(true); const rt = p.fromScene(cena, 0.01, 0.1, 60); cena.position.set(0, 0, 0); cena.updateMatrixWorld(true); cena.environment = rt.texture; p.dispose(); fora.forEach((o) => { o.visible = true; }); }
  return { cena, clicaveis, chao, telas, leds, luzes, focos, cobrir, pintarQuadro, pintarTelao, videoTelao, quadroTelao, assar, refletir, texCanvas };
}
