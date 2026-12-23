/**
 * Repo.gs — o ÚNICO arquivo que toca na planilha.
 * Lê a aba inteira de uma vez e devolve objetos montados pelo cabeçalho.
 * Converte tipos na ida e na volta (ver TABELAS em Config.gs).
 */

const Repo = (function () {

  function planilha() {
    const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  }

  function aba(tabela) {
    const s = planilha().getSheetByName(tabela);
    if (!s) throw new Error('Aba "' + tabela + '" não encontrada. Rode setup() no editor.');
    return s;
  }

  function lerCelula(v, tipo) {
    if (v === '' || v === null || v === undefined) return tipo === 'bool' ? false : '';
    if (v instanceof Date) {
      return Utilities.formatDate(v, TZ, tipo === 'month' ? 'yyyy-MM' : 'yyyy-MM-dd');
    }
    switch (tipo) {
      case 'num': return Number(v);
      case 'int': return parseInt(v, 10);
      case 'bool': return v === true || String(v).toUpperCase() === 'TRUE';
      default: return String(v);
    }
  }

  function escreverCelula(v, tipo) {
    if (tipo === 'bool') return v === true || String(v).toUpperCase() === 'TRUE';
    if (v === '' || v === null || v === undefined) return '';
    if (tipo === 'num') return Number(v);
    if (tipo === 'int') return parseInt(v, 10);
    return String(v);
  }

  /** Lê a aba: devolve {sheet, cols, linhas:[{_linha, ...campos}]}. */
  function ler(tabela) {
    const sheet = aba(tabela);
    const cols = colunas(tabela);
    const ultima = sheet.getLastRow();
    const largura = cols.length;

    const cabecalho = sheet.getRange(1, 1, 1, largura).getValues()[0];
    cols.forEach(function (c, i) {
      if (cabecalho[i] !== c.nome) {
        throw new Error('Cabeçalho de ' + tabela + ' mudou: coluna ' + (i + 1) +
          ' deveria ser "' + c.nome + '" e está "' + cabecalho[i] + '".');
      }
    });

    if (ultima < 2) return { sheet: sheet, cols: cols, linhas: [] };
    const valores = sheet.getRange(2, 1, ultima - 1, largura).getValues();
    const linhas = [];
    valores.forEach(function (row, i) {
      if (row.every(function (v) { return v === '' || v === false; })) return; // linha vazia
      const obj = { _linha: i + 2 };
      cols.forEach(function (c, j) { obj[c.nome] = lerCelula(row[j], c.tipo); });
      linhas.push(obj);
    });
    return { sheet: sheet, cols: cols, linhas: linhas };
  }

  function semLinha(obj) {
    const o = {};
    Object.keys(obj).forEach(function (k) { if (k !== '_linha') o[k] = obj[k]; });
    return o;
  }

  function paraLinha(obj, cols) {
    return cols.map(function (c) { return escreverCelula(obj[c.nome], c.tipo); });
  }

  /** Lista objetos (sem _linha). filtro opcional. */
  function listar(tabela, filtro) {
    const linhas = ler(tabela).linhas.map(semLinha);
    return filtro ? linhas.filter(filtro) : linhas;
  }

  /** Insere vários objetos depois da última linha, num único setValues. */
  function inserir(tabela, objs) {
    if (!objs.length) return;
    const sheet = aba(tabela);
    const cols = colunas(tabela);
    const inicio = Math.max(sheet.getLastRow(), 1) + 1;
    const faltam = inicio + objs.length - 1 - sheet.getMaxRows();
    if (faltam > 0) sheet.insertRowsAfter(sheet.getMaxRows(), faltam);
    sheet.getRange(inicio, 1, objs.length, cols.length)
      .setValues(objs.map(function (o) { return paraLinha(o, cols); }));
  }

  /** Atualiza as linhas que passam no predicado com os campos dados. Devolve quantas. */
  function atualizarOnde(tabela, predicado, campos) {
    const d = ler(tabela);
    let n = 0;
    d.linhas.forEach(function (l) {
      if (!predicado(semLinha(l))) return;
      const novo = Object.assign({}, l, campos);
      d.sheet.getRange(l._linha, 1, 1, d.cols.length).setValues([paraLinha(novo, d.cols)]);
      n++;
    });
    return n;
  }

  function atualizar(tabela, id, campos) {
    return atualizarOnde(tabela, function (x) { return x.id === id; }, campos);
  }

  /** Apaga as linhas que passam no predicado (de baixo para cima). Devolve quantas. */
  function excluirOnde(tabela, predicado) {
    const d = ler(tabela);
    const alvo = d.linhas.filter(function (l) { return predicado(semLinha(l)); })
      .map(function (l) { return l._linha; })
      .sort(function (a, b) { return b - a; });
    alvo.forEach(function (linha) { d.sheet.deleteRow(linha); });
    return alvo.length;
  }

  /** Garante uma execução por vez nos trechos que escrevem. */
  function comLock(fn) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try { return fn(); } finally { lock.releaseLock(); }
  }

  return {
    planilha: planilha,
    aba: aba,
    listar: listar,
    inserir: inserir,
    atualizar: atualizar,
    atualizarOnde: atualizarOnde,
    excluirOnde: excluirOnde,
    comLock: comLock
  };
})();
