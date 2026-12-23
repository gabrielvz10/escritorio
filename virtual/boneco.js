// How each person looks: suit, tie, hair and the face made from the photo (or a simple drawn face when there is none).
// The 3D people are built in pessoa3d.js.

export const TERNOS = ["#1c2a4a", "#16181d", "#3a3f48", "#2f4f86", "#4a3a2c", "#5a6270"];
export const GRAVATAS = ["#1f3a7a", "#8c1d2b", "#16181d", "#c9a227", "#2c6e49", "#5a6fb5", "#6a2f6a"];
export const CABELOS = ["careca", "#1d1612", "#3d2a1c", "#6b4a2e", "#9a7a4a", "#7a7a7a"];
export const PELES = ["#f2c9a0", "#e0ac80", "#c68a5e", "#8d5a3b"];

function hashTxt(s) { let h = 0; for (const ch of s || "") h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
export function visualPadrao(uid) { const h = hashTxt(uid); return { pele: PELES[h % 4], cabelo: CABELOS[1 + ((h >> 3) % 5)], roupa: TERNOS[(h >> 7) % TERNOS.length], gravata: GRAVATAS[(h >> 11) % GRAVATAS.length] }; }
// The team's own suits, by first name; anyone else gets a suit picked from the user id.
const EQUIPE = {
  rafael: { nome: "Dr. Rafael", pele: "#e0ac80", cabelo: "careca", roupa: "#16181d", gravata: "#16181d" },
  gabriel: { nome: "Gabriel", pele: "#e0ac80", cabelo: "#1d1612", roupa: "#1c2a4a", gravata: "#1f3a7a" },
  eduardo: { nome: "Eduardo", pele: "#c68a5e", cabelo: "#1d1612", roupa: "#2f4f86", gravata: "#5a6fb5" },
  lucas: { nome: "Lucas", pele: "#e0ac80", cabelo: "#1d1612", roupa: "#1c2a4a", gravata: "#1f3a7a" },
};
const APELIDOS = { dudu: "eduardo", edu: "eduardo", rafa: "rafael", gabi: "gabriel", biel: "gabriel", luquinhas: "lucas" };
// "Dr. Rafael", "Gabriel", "dudu" or the start of an e-mail ("gabrielsilva10", for accounts without a name) -> the team member, or null.
export function daEquipe(nome) {
  const n = (nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/^dra?\.?\s+/, "").split(/[ @]/)[0], so = n.replace(/[^a-z]/g, "");
  return EQUIPE[so] ? so : APELIDOS[so] ? APELIDOS[so] : /[\d._-]/.test(n) || so.length > 9 ? Object.keys(EQUIPE).find((k) => so.startsWith(k)) || null : null;
}
export function visualDe(uid, primeiroNome) { return { ...(EQUIPE[daEquipe(primeiroNome)] || visualPadrao(uid)) }; }
// Old saved looks (from the pixel version) may have colours that are not in these lists.
export function normalizar(v) {
  const p = visualPadrao("x"); v = v || {};
  return { pele: v.pele || p.pele, cabelo: v.cabelo || p.cabelo, roupa: TERNOS.includes(v.roupa) ? v.roupa : TERNOS[0], gravata: v.gravata || GRAVATAS[0] };
}

export function tom(hex, k) { // k < 0 darker, k > 0 lighter
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return "#" + [f(r), f(g), f(b)].map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, "0")).join("");
}

// ---------- face ----------
export const ROSTO_W = 256, ROSTO_H = 320;
// No photo yet: a simple friendly face.
export function rostoDesenhado(pele, cabelo) {
  const c = document.createElement("canvas"); c.width = ROSTO_W; c.height = ROSTO_H; const g = c.getContext("2d");
  g.fillStyle = pele; g.fillRect(0, 0, ROSTO_W, ROSTO_H);
  const escuro = "#2a2230";
  if (cabelo !== "careca") { g.fillStyle = cabelo; g.beginPath(); g.ellipse(128, 18, 120, 70, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = tom(pele, -0.12); g.beginPath(); g.ellipse(128, 196, 16, 10, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = escuro; [92, 164].forEach((x) => { g.beginPath(); g.ellipse(x, 150, 11, 14, 0, 0, Math.PI * 2); g.fill(); });
  g.fillStyle = "#fff"; [96, 168].forEach((x) => { g.beginPath(); g.arc(x, 145, 4, 0, Math.PI * 2); g.fill(); });
  g.strokeStyle = escuro; g.lineWidth = 7; g.lineCap = "round";
  [[72, 112], [144, 184]].forEach(([a, b]) => { g.beginPath(); g.moveTo(a, 122); g.quadraticCurveTo((a + b) / 2, 112, b, 122); g.stroke(); });
  g.lineWidth = 8; g.beginPath(); g.arc(128, 214, 30, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  g.fillStyle = "rgba(230,120,110,.25)"; [70, 186].forEach((x) => { g.beginPath(); g.arc(x, 200, 18, 0, Math.PI * 2); g.fill(); });
  c.pele = pele; return c;
}

// Small round picture for lists.
export function avatar(rosto, v, px) {
  const c = document.createElement("canvas"); const d = Math.max(2, Math.min(window.devicePixelRatio || 1, 3)); c.width = c.height = Math.round(px * d); c.style.width = c.style.height = px + "px";
  const g = c.getContext("2d"), r = c.width / 2;
  g.fillStyle = v.roupa; g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.arc(r, r, r - d, 0, Math.PI * 2); g.clip();
  if (rosto.recorte) { // the head fills the circle; shrunk by halves, because one big jump leaves the face jagged
    const h = c.width * 1.02, w = h * rosto.width / rosto.height; let de = rosto;
    while (de.height > h * 2) { const m = document.createElement("canvas"); m.width = Math.ceil(de.width / 2); m.height = Math.ceil(de.height / 2); const q = m.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(de, 0, 0, m.width, m.height); de = m; }
    g.imageSmoothingQuality = "high"; g.drawImage(de, (c.width - w) / 2, c.width * 0.03, w, h);
  }
  else g.drawImage(rosto, -r * 0.08, -r * 0.18, c.width * 1.16, c.width * 1.16 * ROSTO_H / ROSTO_W);
  g.restore();
  return c;
}
