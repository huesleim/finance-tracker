/**
 * Setup.gs — rodar à mão no editor do Apps Script.
 *   setup()             cria abas e cabeçalhos que faltarem e o cadastro inicial (pode rodar de novo sem duplicar)
 *   instalarGatilhos()  agenda os recorrentes para todo dia 1, às 3h
 */

function setup() {
  // Guarda o ID da planilha: o Web App passa a abrir sempre esta, mesmo fora do editor.
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SPREADSHEET_ID')) {
    props.setProperty('SPREADSHEET_ID', SpreadsheetApp.getActiveSpreadsheet().getId());
  }
  const ss = Repo.planilha();
  Object.keys(TABELAS).forEach(function (tabela) {
    const cols = colunas(tabela);
    let sheet = ss.getSheetByName(tabela);
    if (!sheet) sheet = ss.insertSheet(tabela);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, cols.length).setValues([cols.map(function (c) { return c.nome; })])
        .setFontWeight('bold').setFontColor('#ffffff').setBackground('#1f3864');
      sheet.setFrozenRows(1);
    }
    // Formatos por coluna: texto para datas/meses/ids (o Sheets não converte), número para valores.
    cols.forEach(function (c, i) {
      const faixa = sheet.getRange(2, i + 1, sheet.getMaxRows() - 1, 1);
      if (c.tipo === 'text' || c.tipo === 'date' || c.tipo === 'month') faixa.setNumberFormat('@');
      if (c.tipo === 'num') faixa.setNumberFormat('#,##0.00');
      if (c.tipo === 'int') faixa.setNumberFormat('0');
    });
  });

  if (!Repo.listar('CATEGORIAS').length) {
    Repo.inserir('CATEGORIAS', SEED_CATEGORIAS.map(function (c) { return { nome: c[0], tipo: c[1], cor: c[2] }; }));
  }
  if (!Repo.listar('CARTEIRAS').length) {
    Repo.inserir('CARTEIRAS', [
      { id: novoId(), nome: 'Conta', tipo: 'conta', dia_fechamento: '', dia_vencimento: '', ativa: true },
      { id: novoId(), nome: 'Cartão de crédito', tipo: 'cartao', dia_fechamento: 2, dia_vencimento: 9, ativa: true }
    ]);
  }
  console.log('Setup ok.');
}

function instalarGatilhos() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'gatilhoRecorrentesMensal'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('gatilhoRecorrentesMensal').timeBased().onMonthDay(1).atHour(3).create();
  console.log('Gatilho mensal instalado.');
}
