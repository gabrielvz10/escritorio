// What the app offers: states (tabs) and, for each model, the fields to fill.
// The model files themselves (Word + letterhead) are stored in Firebase, protected by login.
(function (global) {
  // OAB of Dr. Rafael per tab. Mato Grosso uses the DF one until there is a supplementary OAB/MT.
  const ESTADOS = [
    { id: "ES", nome: "Espírito Santo", oab: { uf: "ES", num: "44.686" }, local: "Espírito Santo", localRecibo: "Espírito Santo" },
    { id: "MG", nome: "Minas Gerais", oab: { uf: "MG", num: "255.259" }, local: "Minas Gerais", localRecibo: "Minas Gerais" },
    { id: "MT", nome: "Mato Grosso", oab: { uf: "DF", num: "75.142" }, local: "Mato Grosso", localRecibo: "Mato Grosso" },
    { id: "DF", nome: "Distrito Federal", oab: { uf: "DF", num: "75.142" }, local: "Brasília", localRecibo: "Brasília/DF" },
  ];

  // Field groups reused by several models.
  const CONTRATANTE = [
    { id: "contratante_nome", rotulo: "Nome completo do contratante", tipo: "nome" },
    { id: "contratante_genero", rotulo: "Gênero do contratante", tipo: "genero" },
    { id: "contratante_cpf", rotulo: "CPF do contratante", tipo: "cpf" },
    { id: "contratante_telefone", rotulo: "Celular do contratante", tipo: "telefone" },
    { id: "contratante_endereco", rotulo: "Endereço do contratante", tipo: "endereco", dica: "Rua, número, bairro, cidade/UF e CEP" },
  ];
  // These two contracts have no address in the office's own model.
  const CONTRATANTE_SEM_ENDERECO = CONTRATANTE.filter((c) => c.id !== "contratante_endereco");
  const CUSTODIADO = [
    { id: "custodiado_nome", rotulo: "Nome completo do custodiado", tipo: "nome" },
    { id: "custodiado_genero", rotulo: "Gênero do custodiado", tipo: "genero" },
    { id: "processo", rotulo: "Nº do processo", tipo: "processo" },
  ];
  const HONORARIOS = [
    { id: "valor", rotulo: "Valor do contrato (R$)", tipo: "valor" },
    { id: "pagamento", rotulo: "Forma de pagamento", tipo: "pagamento" },
  ];
  const DATA = [{ id: "data", rotulo: "Data do documento", tipo: "data", padraoHoje: true }];

  const MODELOS = [
    { id: "contrato-habeas-corpus", titulo: "Contrato de Habeas Corpus", tipo: "Contrato", estados: ["ES", "MG", "MT", "DF"], avistaDireto: true,
      grupos: [["Contratante", CONTRATANTE_SEM_ENDERECO], ["Custodiado e processo", CUSTODIADO], ["Honorários", HONORARIOS], ["Data", DATA]] },
    { id: "contrato-hc-exito-fianca", titulo: "Habeas Corpus Fiança (no êxito)", tipo: "Contrato", estados: ["ES", "MG", "MT", "DF"],
      grupos: [["Contratante", CONTRATANTE], ["Custodiado e processo", CUSTODIADO], ["Honorários", [
        { id: "valor", rotulo: "Valor do contrato (R$)", tipo: "valor" },
        { id: "pagamento", rotulo: "Forma de pagamento", tipo: "pagamento", formas: ["exito", "avista", "parcelado", "entrada", "livre"] },
      ]], ["Data", DATA]] },
    { id: "contrato-audiencia-custodia", titulo: "Contrato de Audiência de Custódia", tipo: "Contrato", estados: ["ES", "MG", "MT", "DF"],
      grupos: [["Contratante", CONTRATANTE_SEM_ENDERECO], ["Custodiado e processo", [...CUSTODIADO, { id: "data_audiencia", rotulo: "Data da audiência de custódia", tipo: "data", padraoHoje: true }]], ["Honorários", HONORARIOS], ["Data", DATA]] },
    { id: "contrato-acompanhamento-processo", titulo: "Contrato de Acompanhamento do Processo", tipo: "Contrato", estados: ["ES", "MG", "MT", "DF"],
      grupos: [["Contratante", CONTRATANTE], ["Custodiado e processo", CUSTODIADO], ["Honorários", HONORARIOS], ["Data", DATA]] },
    { id: "recibo", titulo: "Recibo", tipo: "Recibo", estados: ["ES", "MG", "MT", "DF"],
      grupos: [["Quem pagou", [
        { id: "contratante_nome", rotulo: "Nome completo do contratante", tipo: "nome" },
        { id: "contratante_genero", rotulo: "Gênero do contratante", tipo: "genero" },
        { id: "contratante_cpf", rotulo: "CPF do contratante", tipo: "cpf" },
        { id: "valor_pago", rotulo: "Valor que foi pago (R$)", tipo: "valor" },
      ]], ["Acusado e processo", [
        { id: "parentesco_recibo", rotulo: "O acusado é … de quem pagou", tipo: "escolha", padrao: "seu filho",
          opcoes: ["seu filho", "sua filha", "seu marido", "sua esposa", "seu companheiro", "sua companheira", "seu pai", "sua mãe", "seu irmão", "sua irmã", "seu neto", "sua neta", "seu sobrinho", "sua sobrinha", "seu genro", "sua nora", "seu primo", "sua prima", "seu tio", "sua tia", "seu amigo", "sua amiga", "seu familiar"],
          dica: "No recibo sai: \"…audiência de custódia de seu filho, NOME…\"" },
        { id: "acusado_nome", rotulo: "Nome completo do acusado", tipo: "nome" },
        { id: "processo", rotulo: "Nº do processo", tipo: "processo" },
      ]], ["Data", DATA]] },
    { id: "procuracao", titulo: "Procuração", tipo: "Procuração", estados: ["ES", "MG", "MT", "DF"],
      grupos: [["Autuado (outorgante)", [
        { id: "autuado_nome", rotulo: "Nome completo do autuado", tipo: "nome" },
        { id: "autuado_genero", rotulo: "Gênero do autuado", tipo: "genero" },
        { id: "autuado_cpf", rotulo: "CPF do autuado", tipo: "cpf" },
        { id: "autuado_mae", rotulo: "Nome completo da mãe", tipo: "nome" },
        { id: "autuado_pai", rotulo: "Nome completo do pai", tipo: "nome", opcional: true, dica: "Deixe em branco se não constar" },
      ]]] },
    { id: "habilitacao-mt", titulo: "Habilitação Específica — Custódia", tipo: "Petição", estados: ["MT"],
      grupos: [["Custodiado", [{ id: "custodiados", rotulo: "Nome completo do custodiado", tipo: "nomes" }]]] },
    { id: "habilitacao-mg", titulo: "Habilitação Específica — Custódia", tipo: "Petição", estados: ["MG"],
      grupos: [["Custodiado", [{ id: "custodiados", rotulo: "Nome completo do custodiado", tipo: "nomes" }]]] },
    { id: "habilitacao-es", titulo: "Habilitação — Audiência de Custódia", tipo: "Petição", estados: ["ES"],
      grupos: [["Custodiado e audiência", [
        { id: "custodiado_nome", rotulo: "Nome completo do custodiado", tipo: "nome" },
        { id: "custodiado_genero", rotulo: "Gênero do custodiado", tipo: "genero" },
        { id: "processo", rotulo: "Nº do processo", tipo: "processo" },
        { id: "data_audiencia", rotulo: "Data da audiência", tipo: "data", padraoHoje: true },
      ]]] },
  ];

  global.Catalogo = { ESTADOS, MODELOS };
})(window);
