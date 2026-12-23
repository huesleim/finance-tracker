/**
 * Credito.gs — projeção das faturas de um cartão.
 * Junta o que já está lançado (parcelas e compras) com os recorrentes que ainda vão cair.
 */

/**
 * Parte pura. Uma linha por mês, do mês pedido até um mês depois da última parcela.
 * @param {string} mesInicial 'yyyy-MM'
 * @param {string} mesAtual 'yyyy-MM' (recorrentes só são previstos daqui para a frente)
 * @return {Object[]} [{mes, total, diferenca, itens: [{descricao, valor, categoria, restantes}]}]
 */
function projetarFaturas(mesInicial, mesAtual, cartao, lancamentos, compras, recorrentes) {
  const comprasPorId = porId(compras);
  const doCartao = lancamentos.filter(function (l) {
    return l.carteira_id === cartao.id && l.tipo === 'despesa' && l.mes_fatura >= mesInicial;
  });

  let ultimaParcela = mesInicial;
  doCartao.forEach(function (l) {
    if (l.compra_id && l.mes_fatura > ultimaParcela) ultimaParcela = l.mes_fatura;
  });
  const fim = somarMeses(ultimaParcela, 1);

  const recsDoCartao = recorrentes.filter(function (r) { return r.carteira_id === cartao.id && r.tipo === 'despesa'; });
  const carteiras = porId([cartao]);
  const previstos = [];
  // Começa um mês antes: depois do fechamento, o recorrente cai na fatura seguinte.
  for (let m = somarMeses(mesInicial, -1); m <= fim; m = somarMeses(m, 1)) {
    if (m < mesAtual) continue;
    lancamentosRecorrentesDoMes(m, recsDoCartao, lancamentos, carteiras, function () { return ''; })
      .forEach(function (l) { previstos.push(l); });
  }

  const todos = doCartao.concat(previstos);
  const meses = [];
  for (let m = mesInicial; m <= fim; m = somarMeses(m, 1)) {
    const itens = todos.filter(function (l) { return l.mes_fatura === m; }).map(function (l) {
      const c = comprasPorId[l.compra_id];
      return {
        descricao: l.descricao, valor: l.valor, categoria: l.categoria,
        parcela_n: l.parcela_n, n_parcelas: c ? c.n_parcelas : '',
        // quantas faturas ainda faltam depois desta; '' = recorrente, sem fim
        restantes: l.recorrente_id ? '' : c ? Math.max(c.n_parcelas - l.parcela_n, 0) : 0
      };
    });
    const total = arred2(itens.reduce(function (s, l) { return s + l.valor; }, 0));
    const anterior = meses[meses.length - 1];
    meses.push({ mes: m, total: total, diferenca: anterior ? arred2(total - anterior.total) : 0, itens: itens });
  }
  return meses;
}

/** Compras parceladas com parcela a partir do mês: quantas faltam, quanto falta e quando acaba. Pura. */
function parcelasEmAberto(mes, carteiraId, lancamentos, compras) {
  return compras
    .filter(function (c) { return c.carteira_id === carteiraId; })
    .map(function (c) {
      const restantes = lancamentos.filter(function (l) { return l.compra_id === c.id && mesReferencia(l) >= mes; });
      if (!restantes.length) return null;
      restantes.sort(function (a, b) { return a.parcela_n - b.parcela_n; });
      return Object.assign({}, restantes[0], {
        n_parcelas: c.n_parcelas,
        falta: arred2(restantes.reduce(function (s, l) { return s + l.valor; }, 0)),
        termina: mesReferencia(restantes[restantes.length - 1])
      });
    })
    .filter(function (x) { return x; })
    .sort(function (a, b) { return a.termina < b.termina ? -1 : a.termina > b.termina ? 1 : b.valor - a.valor; });
}

function detalharCredito(mes, carteiraId) {
  const cartoes = Repo.listar('CARTEIRAS', function (c) { return c.ativa && c.tipo === 'cartao'; });
  const cartao = cartoes.filter(function (c) { return c.id === carteiraId; })[0] || cartoes[0];
  if (!cartao) return { cartao: null };

  const lancs = Repo.listar('LANCAMENTOS');
  const compras = Repo.listar('COMPRAS_PARCELADAS');
  const comprasPorId = porId(compras);
  const itens = lancs.filter(function (l) {
    return l.carteira_id === cartao.id && l.tipo === 'despesa' && l.mes_fatura === mes;
  });
  itens.forEach(function (l) { if (comprasPorId[l.compra_id]) l.n_parcelas = comprasPorId[l.compra_id].n_parcelas; });
  itens.sort(function (a, b) { return b.valor - a.valor; });

  const daAnterior = lancs.filter(function (l) {
    return l.carteira_id === cartao.id && l.tipo === 'despesa' && l.mes_fatura === somarMeses(mes, -1);
  });
  return {
    cartao: cartao,
    anterior: daAnterior.length ? arred2(daAnterior.reduce(function (s, l) { return s + l.valor; }, 0)) : null,
    vencimento: vencimentoFatura(mes, cartao.dia_vencimento || 1),
    itens: itens,
    projecao: projetarFaturas(mes, mesDe(hojeISO()), cartao, lancs, compras, Repo.listar('RECORRENTES')),
    parcelas: parcelasEmAberto(mes, cartao.id, lancs, compras)
  };
}
