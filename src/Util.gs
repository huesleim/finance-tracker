/**
 * Util.gs — funções pequenas e puras usadas em todo o projeto.
 * Datas circulam sempre como texto ISO: 'yyyy-MM-dd' (data) e 'yyyy-MM' (mês).
 */

function pad2(n) {
  return (n < 10 ? '0' : '') + n;
}

/** 'Mercado  Livre - Cadeira ' -> 'MERCADO LIVRE - CADEIRA' (sem acento, maiúsculas, espaços únicos) */
function normalizarTexto(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Arredonda para centavos sem o erro clássico de 1.005 -> 1.00 */
function arred2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

/** '1.234,56' -> 1234.56 | '12,5' -> 12.5 | '12.5' -> 12.5 | 12.5 -> 12.5 */
function parseValor(v) {
  if (typeof v === 'number') return v;
  let s = String(v || '').replace(/[R$\s]/g, '');
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  if (s === '' || isNaN(n)) throw new Error('Valor inválido: ' + v);
  return n;
}

function diasNoMes(ano, mes1a12) {
  return new Date(Date.UTC(ano, mes1a12, 0)).getUTCDate();
}

/** '2027-01-31' + 1 -> '2027-02-28' (o dia é limitado ao fim do mês) */
function addMeses(dataISO, k) {
  const p = dataISO.split('-').map(Number);
  const total = p[0] * 12 + (p[1] - 1) + k;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const dia = Math.min(p[2], diasNoMes(ano, mes));
  return ano + '-' + pad2(mes) + '-' + pad2(dia);
}

/** '2026-12' + 1 -> '2027-01' */
function somarMeses(mesISO, k) {
  return addMeses(mesISO + '-01', k).slice(0, 7);
}

function mesDe(dataISO) {
  return String(dataISO).slice(0, 7);
}

/** Data do mês com o dia limitado ao último dia: ('2027-02', 31) -> '2027-02-28' */
function dataNoMes(mesISO, dia) {
  const p = mesISO.split('-').map(Number);
  return mesISO + '-' + pad2(Math.min(dia, diasNoMes(p[0], p[1])));
}

function hojeISO() {
  if (typeof Utilities !== 'undefined') {
    return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  }
  const d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function novoId() {
  if (typeof Utilities !== 'undefined') return Utilities.getUuid();
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function porId(lista) {
  const m = {};
  lista.forEach(function (x) { m[x.id] = x; });
  return m;
}
