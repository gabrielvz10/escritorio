// The board in the computer room: today's custody hearings, straight from the Custódias app, always up to date.
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, query, where, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { fs, auth } from "./comum.js";

const UFS = { AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins" };
const hoje = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

// pintar(lista, aviso): lista = [{ hora, nome, estado, resultado }], aviso = text shown when there is no list yet
export function ligarQuadro(pintar) {
  let dia = "", parar = null, usuario = null;
  const ouvir = () => {
    if (parar) { parar(); parar = null; } dia = hoje(); if (!usuario) { pintar(null, "Entre para ver as custódias"); return; } // signed out: no names left on the board
    parar = onSnapshot(query(collection(fs, "custodias"), where("dataAudiencia", "==", dia)), (s) => {
      pintar(s.docs.map((d) => d.data()).filter((c) => c.autuado && c.audienciaMarcada)
        .map((c) => ({ hora: c.horaAudiencia || "", nome: c.autuado, estado: UFS[c.estado] || c.estado || "", resultado: c.resultado || "" }))
        .sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99") || a.nome.localeCompare(b.nome)));
    }, () => pintar(null, "Não consegui carregar as custódias"));
  };
  pintar(null, "Carregando as custódias…");
  onAuthStateChanged(auth, (u) => { usuario = u; ouvir(); });
  setInterval(() => { if (hoje() !== dia) ouvir(); }, 30000); // a new day starts with a clean board
}
