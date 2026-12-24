// Runs before each tool: who I am and what I may do, left here by the main page (index.html). The database rules decide for real; this only hides what would be refused.
(function () {
  var app = location.pathname.replace(/\/[^/]*$/, "").split("/").pop(), a = null;
  try { a = JSON.parse(sessionStorage.getItem("escritorio-acesso")); } catch (e) {}
  if (!a || window.top === window) { location.replace("../index.html#" + app); a = a || { pode: {}, equipe: [], ranking: [], fecham: [] }; }
  var n = function (f) { return a.dono ? 2 : Number((a.pode || {})[f]) || 0; };
  window.Acesso = { nome: a.nome, dono: a.dono, tudo: a.dono || !!a.tudo, get equipe() { try { return JSON.parse(sessionStorage.getItem("escritorio-acesso")).equipe; } catch (e) { return a.equipe; } }, // always today's list, even if someone was added just now
    ranking: a.ranking, fecham: a.fecham, nivel: n, mexe: n(app) >= 2 };
  if (n(app) < 2) document.documentElement.setAttribute("data-so-ver", "");
})();
