// Copies the due dates of the signed-in person's cobranças to "agenda-cobrancas/<their id>",
// so the office Agenda can show them to the team. Only the owner can write it (see Firebase rules).
// The contracts themselves stay private under users/<id>/contratos.
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const pad = (n) => String(n).padStart(2, "0");
function addMonths(iso, k) {
  const [y, m, d] = iso.split("-").map(Number);
  const total = (m - 1) + k;
  const ny = y + Math.floor(total / 12), nm = ((total % 12) + 12) % 12;
  const last = new Date(ny, nm + 1, 0).getDate();
  return ny + "-" + pad(nm + 1) + "-" + pad(Math.min(d, last));
}
// Same counting as the Cobranças app: entrada is item 0, parcelas are 1..N.
function vencimentosDe(c) {
  const pagas = c.pagas || {};
  const j = Number(c.valorJaPago) || 0, v = Number(c.valorParcela) || 0;
  const antes = j > 0 && v > 0 ? Math.round(j / v) : 0;
  const contratante = c.contratante ? c.contratante + (c.parentesco ? " (" + c.parentesco + ")" : "") : (c.parentesco && c.parentesco !== "Próprio cliente" ? c.parentesco : "");
  const base = { cliente: c.cliente || "", contratante, processo: c.processo || "" };
  const out = [];
  const ent = Number(c.valorEntrada) || 0;
  if (ent > 0) out.push(Object.assign({ venc: c.dataEntrada || c.primeiroVencimento, parcela: "Entrada", valor: ent, paga: !!pagas["0"] }, base));
  for (let i = 1; i <= c.parcelas; i++) {
    out.push(Object.assign({ venc: addMonths(c.primeiroVencimento, i - 1), parcela: "Parcela " + (i + antes) + "/" + (c.parcelas + antes), valor: Number((c.valores || [])[i - 1]) || v, paga: !!pagas[String(i)] }, base));
  }
  return out;
}

let ultimo = null;
export async function espelharCobrancas(fs, user, contratos) {
  if (!user) return;
  const itens = contratos
    .filter((c) => c.cliente && c.parcelas >= 1 && c.primeiroVencimento)
    .flatMap(vencimentosDe)
    .sort((a, b) => a.venc.localeCompare(b.venc));
  const dono = (user.displayName || user.email || "").split(" ")[0];
  const chave = JSON.stringify([dono, itens]);
  if (chave === ultimo) return;
  const ref = doc(fs, "agenda-cobrancas", user.uid);
  try {
    if (ultimo === null) {
      const atual = await getDoc(ref);
      if (atual.exists() && JSON.stringify([atual.data().dono, atual.data().itens]) === chave) { ultimo = chave; return; }
    }
    await setDoc(ref, { dono, donoEmail: (user.email || "").toLowerCase(), itens, atualizadoEm: new Date().toISOString() });
    ultimo = chave;
  } catch (e) { /* not on the team, or offline: the Agenda just won't show these yet */ }
}
