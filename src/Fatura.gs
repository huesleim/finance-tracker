/**
 * Fatura.gs — em que fatura cai uma compra no cartão.
 * Regra: compra até o dia de fechamento entra na fatura do próprio mês;
 * depois do fechamento, entra na fatura do mês seguinte.
 * Ex. (fecha dia 2): 02/12 -> '2026-12' | 05/12 -> '2027-01'
 */

function mesFatura(dataISO, diaFechamento) {
  const dia = Number(dataISO.slice(8, 10));
  const mes = mesDe(dataISO);
  return dia <= Number(diaFechamento) ? mes : somarMeses(mes, 1);
}

/** Data de vencimento de uma fatura: ('2027-01', 9) -> '2027-01-09' */
function vencimentoFatura(mesISO, diaVencimento) {
  return dataNoMes(mesISO, Number(diaVencimento));
}

/**
 * Mês em que o lançamento "pesa": cartão pelo mês da fatura, o resto pela data.
 * É o critério da lista do mês.
 */
function mesReferencia(lanc) {
  return lanc.mes_fatura || mesDe(lanc.data);
}
