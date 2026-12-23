// Roda rodarTestes() no Node, carregando os .gs puros num mesmo contexto (como o Apps Script faz).
// Uso: node tools/run_tests.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = path.join(__dirname, '..', 'src');
const arquivos = ['Config.gs', 'Util.gs', 'Fatura.gs', 'Parcelas.gs', 'Recorrentes.gs', 'Regras.gs', 'Lancamentos.gs', 'Credito.gs', 'Carteiras.gs', 'Edicao.gs', 'Investimentos.gs', 'Testes.gs'];
const ctx = vm.createContext({ console: console });
const codigo = arquivos.map(function (f) { return fs.readFileSync(path.join(src, f), 'utf8'); }).join('\n;\n');
vm.runInContext(codigo + '\n;this.__r = rodarTestes();', ctx, { filename: 'src' });
process.exit(ctx.__r.falhas.length ? 1 : 0);
