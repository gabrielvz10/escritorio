// The office floor plan, furniture, and walking paths.
// Positions are in tiles: tile (x, y) has its centre at (x + 0.5, y + 0.5).

export const W = 40, H = 24;
export const SALAS = {
  rafael: { nome: "Sala do Dr. Rafael", piso: "madeira", x0: 1, y0: 1, x1: 12, y1: 9 },
  reuniao: { nome: "Sala de reunião", piso: "madeira2", x0: 14, y0: 1, x1: 26, y1: 9 },
  pcs: { nome: "Sala dos computadores", piso: "carpete", x0: 28, y0: 1, x1: 38, y1: 9 },
  corredor: { nome: "Corredor", piso: "corredor", x0: 1, y0: 11, x1: 38, y1: 12 },
  recepcao: { nome: "Recepção", piso: "pedra", x0: 1, y0: 14, x1: 12, y1: 22 },
  telao: { nome: "Sala do telão", piso: "cinema", x0: 14, y0: 14, x1: 30, y1: 22 },
  quarto: { nome: "Dormitório", piso: "madeira2", x0: 32, y0: 14, x1: 38, y1: 20 },
};
const PORTAS = [[6, 10], [7, 10], [19, 10], [20, 10], [21, 10], [32, 10], [33, 10], [8, 13], [9, 13], [34, 13], [35, 13], [13, 15], [13, 16], [6, 23], [7, 23]];
export const piso = []; // piso[y][x] = room id, "porta", "entrada" or null (wall)
for (let y = 0; y < H; y++) piso.push(new Array(W).fill(null));
Object.entries(SALAS).forEach(([id, s]) => { for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) piso[y][x] = id; });
PORTAS.forEach(([x, y]) => { piso[y][x] = y === 23 ? "entrada" : "porta"; });
export const bloqueado = []; for (let y = 0; y < H; y++) bloqueado.push(new Array(W).fill(false));
export const tipoPiso = (x, y) => { const p = piso[y][x]; return SALAS[p] ? SALAS[p].piso : p === "entrada" ? "pedra" : "corredor"; };
export function salaDe(x, y) { const r = piso[Math.round(y)] && piso[Math.round(y)][Math.round(x)]; return SALAS[r] ? SALAS[r].nome : r === "entrada" ? "Chegando" : "Corredor"; }

// Furniture. "livre" items (rugs, the computer chairs) can be walked on.
export const MOVEIS = [];
const movel = (tipo, x, y, w = 1, h = 1, extra = {}) => { MOVEIS.push({ tipo, x, y, w, h, ...extra }); if (extra.livre) return; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) bloqueado[y + j][x + i] = true; };
// Dr. Rafael
movel("tapete", 3, 3, 8, 5, { livre: true, cor: "#7a2e2e", borda: "#c9a227" });
movel("estante", 2, 1, 3, 1); movel("estante", 9, 1, 2, 1);
movel("mesa", 5, 4, 4, 1, { monitor: [6.5], cor: "#5e3a21" });
movel("cadeira-chefe", 6, 3, 2, 1, { costas: "cima" }); movel("cadeira", 5, 6); movel("cadeira", 8, 6);
movel("planta", 12, 1); movel("planta", 1, 9); movel("planta", 12, 9);
// Meeting room
movel("mesa", 17, 4, 7, 2, { cor: "#6b4429" });
[18, 20, 22].forEach((x) => { movel("cadeira", x, 3, 1, 1, { costas: "cima" }); movel("cadeira", x, 6); });
movel("cadeira", 16, 4, 1, 1, { costas: "esq" }); movel("cadeira", 24, 5, 1, 1, { costas: "dir" });
movel("planta", 14, 1); movel("planta", 26, 1); movel("planta", 14, 9); movel("planta", 26, 9);
// Computer room: 4 desks; the chair below each one is where you sit
export const PCS = [{ n: 1, x: 29, y: 3 }, { n: 2, x: 34, y: 3 }, { n: 3, x: 29, y: 6 }, { n: 4, x: 34, y: 6 }];
PCS.forEach((p) => { movel("mesa", p.x, p.y, 2, 1, { monitor: [p.x], pc: p.n, cor: "#4a5068" }); p.senta = { x: p.x + 0.5, y: p.y + 1 }; /* centred on the desk, between two tiles */ movel("cadeira-pc", p.x, p.y + 1, 2, 1, { livre: true }); });
movel("servidor", 38, 1, 1, 2); movel("planta", 28, 9); movel("planta", 38, 9);
// Corridor
movel("planta", 1, 11); movel("bebedouro", 38, 11);
// Reception
movel("tapete-logo", 4, 18, 6, 4, { livre: true });
movel("balcao", 2, 16, 4, 1, { monitor: [3] }); movel("cadeira", 3, 15, 1, 1, { costas: "cima" });
movel("sofa", 10, 14, 3, 1); movel("sofa-lado", 12, 18, 1, 2);
movel("planta", 1, 14); movel("planta", 1, 22); movel("planta", 12, 22);
movel("capacho", 6, 22, 2, 1, { livre: true });
// Big-screen room: the screen on the north wall and two rows of armchairs facing it
movel("telao", 19, 14, 7, 1);
export const CADEIRAS = [];
[18, 20].forEach((y) => [19, 20, 21, 23, 24, 25].forEach((x) => { CADEIRAS.push({ n: CADEIRAS.length + 1, senta: { x, y }, sai: { x, y: y - 1 } }); movel("poltrona-telao", x, y, 1, 1, { livre: true }); }));
movel("planta", 14, 22); movel("planta", 30, 22); movel("planta", 30, 14);
// Bedroom: four beds with the head on the south wall; you get in from the foot of the bed
export const CAMAS = [32, 34, 36, 38].map((x, i) => { movel("cama", x, 19, 1, 2, { n: i + 1 }); return { n: i + 1, x: x + 0.5, pe: 19, senta: { x, y: 18 }, sai: { x, y: 18 } }; });
[33, 35, 37].forEach((x) => movel("criado-mudo", x, 20)); movel("planta", 32, 14); movel("planta", 38, 14);
PCS.forEach((p) => { p.sai = { x: p.senta.x, y: p.senta.y + 1 }; });
export const temCadeira = (x, y) => CADEIRAS.some((c) => c.senta.x === x && c.senta.y === y);
// The place someone has taken: a computer (d.pc), an armchair (d.cadeira) or a bed (d.cama), or null.
export const lugarDe = (d) => (d && ((d.pc && PCS.find((q) => q.n === d.pc)) || (d.cadeira && CADEIRAS.find((q) => q.n === d.cadeira)) || (d.cama && CAMAS.find((q) => q.n === d.cama)))) || null;
export const noLugar = (p, lugar) => Math.abs(p.x - lugar.senta.x) < 0.3 && Math.abs(p.y - lugar.senta.y) < 0.3;
export const ENTRADA = { x: 6.5, y: 22 };
export const CHEGADA = { x: 7, y: 21 };
export const JANELAS = [3, 6, 16, 23, 30, 35]; // on the top outer wall

export function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// ---------- walking ----------
export const livre = (x, y) => x >= 0 && y >= 0 && x < W && y < H && piso[y][x] !== null && !bloqueado[y][x];
// Shortest route between tiles (8 directions, no cutting corners). Returns the tiles to visit, without the start.
export function caminho(de, ate) {
  const sx = Math.round(de.x), sy = Math.round(de.y), tx = Math.round(ate.x), ty = Math.round(ate.y);
  if (!livre(tx, ty)) return [];
  const N = W * H, dist = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), feito = new Uint8Array(N);
  const i0 = sy * W + sx; if (i0 < 0 || i0 >= N) return [];
  dist[i0] = 0;
  const viz = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];
  for (;;) {
    let i = -1, best = Infinity;
    for (let k = 0; k < N; k++) if (!feito[k] && dist[k] < best) { best = dist[k]; i = k; }
    if (i < 0) return [];
    if (i === ty * W + tx) break;
    feito[i] = 1; const x = i % W, y = (i / W) | 0;
    for (const [dx, dy, c] of viz) {
      const nx = x + dx, ny = y + dy; if (!livre(nx, ny)) continue;
      if (dx && dy && (!livre(x + dx, y) || !livre(x, y + dy))) continue;
      const j = ny * W + nx, custo = dist[i] + c + (temCadeira(nx, ny) ? 8 : 0); /* walk around the armchairs */ if (custo < dist[j]) { dist[j] = custo; prev[j] = i; }
    }
  }
  const out = []; for (let i = ty * W + tx; i !== i0 && i >= 0; i = prev[i]) out.push({ x: i % W, y: (i / W) | 0 });
  out.reverse();
  if (ate.x !== tx || ate.y !== ty) out.push({ x: ate.x, y: ate.y }); // finish on the exact spot (first-person positions are not whole tiles)
  return out;
}
export function livreMaisPerto(x, y) {
  const fila = [[x, y]], visto = new Set([x + "," + y]);
  while (fila.length) {
    const [a, b] = fila.shift(); if (livre(a, b)) return { x: a, y: b };
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (a + dx) + "," + (b + dy); if (a + dx >= 0 && b + dy >= 0 && a + dx < W && b + dy < H && !visto.has(k)) { visto.add(k); fila.push([a + dx, b + dy]); } }
  }
  return null;
}
