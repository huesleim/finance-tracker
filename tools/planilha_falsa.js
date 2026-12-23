// Planilha do Google em memória, para rodar os .gs no Node sem tocar em dado real.
// Usada por integration_test.js e pelos testes de tela em tests/e2e.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

function criarPlanilhaFake() {
  const abas = {};
  function aba(nome) {
    const linhas = []; // array de arrays
    let maxRows = 1000;
    const s = {
      _linhas: linhas,
      getLastRow: () => {
        for (let i = linhas.length - 1; i >= 0; i--) if (linhas[i] && linhas[i].some((v) => v !== '' && v !== null && v !== undefined)) return i + 1;
        return 0;
      },
      getMaxRows: () => maxRows,
      insertRowsAfter: (_, n) => { maxRows += n; },
      deleteRow: (r) => { linhas.splice(r - 1, 1); maxRows--; },
      getRange: (r, c, nr, nc) => { const rg = ({
        getValues: () => {
          if (r + nr - 1 > maxRows) throw new Error('fora da grade');
          const out = [];
          for (let i = 0; i < nr; i++) {
            const row = linhas[r - 1 + i] || [];
            const o = [];
            for (let j = 0; j < nc; j++) o.push(row[c - 1 + j] === undefined ? '' : row[c - 1 + j]);
            out.push(o);
          }
          return out;
        },
        setValues: (vals) => {
          if (r + nr - 1 > maxRows) throw new Error('fora da grade ao gravar');
          assert.strictEqual(vals.length, nr, 'linhas do setValues');
          vals.forEach((row, i) => {
            assert.strictEqual(row.length, nc, 'colunas do setValues');
            const alvo = linhas[r - 1 + i] = linhas[r - 1 + i] || [];
            row.forEach((v, j) => { alvo[c - 1 + j] = v; });
          });
          return rg;
        },
        setNumberFormat: () => rg, setFontWeight: () => rg, setFontColor: () => rg, setBackground: () => rg
      }); return rg; },
      setFrozenRows: () => {}
    };
    return s;
  }
  return {
    abas,
    getSheetByName: (n) => abas[n] || null,
    insertSheet: (n) => (abas[n] = aba(n)),
    getId: () => 'fake'
  };
}

/** Carrega todos os .gs num contexto novo. hoje ('yyyy-MM-dd') fixa a data; sem ele, vale a do computador. */
function criarApp(hoje) {
  const ss = criarPlanilhaFake();
  const props = {};
  const ctx = vm.createContext({
    console: { log: () => {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => 'u' + Math.random().toString(36).slice(2, 10),
      formatDate: (d, tz, f) => {
        const p = (n) => String(n).padStart(2, '0');
        const s = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
        return f === 'yyyy-MM' ? s.slice(0, 7) : s;
      }
    },
    ScriptApp: {}
  });
  const src = path.join(__dirname, '..', 'src');
  const gs = fs.readdirSync(src).filter((f) => f.endsWith('.gs')).sort();
  vm.runInContext(gs.map((f) => fs.readFileSync(path.join(src, f), 'utf8')).join('\n;\n'), ctx);
  const run = (code) => vm.runInContext(code, ctx);
  if (hoje) {
    run(`Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super('${hoje}T12:00:00'); } }`);
  }
  return { ss, ctx, run };
}

module.exports = { criarApp };
