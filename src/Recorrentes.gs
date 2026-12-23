/**
 * Recorrentes.gs — lançamentos fixos de todo mês (assinaturas, salário, academia...).
 * Sem 'fim' = todo mês até desativar. Com 'fim' = até aquele mês, inclusive.
 * Idempotente: o par recorrente_id + mês só é lançado uma vez.
 */

/**
 * Parte pura: decide o que lançar no mês. Não toca na planilha.
 * @param {string} mes 'yyyy-MM'
 * @param {Object[]} recorrentes linhas de RECORRENTES
 * @param {Object[]} existentes lançamentos já gravados
 * @param {Object} carteirasPorId
 * @return {Object[]} lançamentos novos
 */
function lancamentosRecorrentesDoMes(mes, recorrentes, existentes, carteirasPorId, gerarId) {
  gerarId = gerarId || novoId;
  const jaLancados = {};
  existentes.forEach(function (l) {
    if (l.recorrente_id) jaLancados[l.recorrente_id + '|' + mesDe(l.data)] = true;
  });

  return recorrentes
    .filter(function (r) {
      return r.ativo &&
        (!r.inicio || r.inicio <= mes) &&
        (!r.fim || r.fim >= mes) &&
        !jaLancados[r.id + '|' + mes];
    })
    .map(function (r) {
      const carteira = carteirasPorId[r.carteira_id];
      if (!carteira) throw new Error('Recorrente "' + r.descricao + '" aponta para uma carteira que não existe.');
      const data = dataNoMes(mes, Number(r.dia) || 1);
      return {
        id: gerarId(),
        data: data,
        descricao: r.descricao,
        valor: arred2(r.valor),
        tipo: r.tipo || 'despesa',
        categoria: r.categoria,
        carteira_id: carteira.id,
        carteira_destino_id: '',
        compra_id: '',
        parcela_n: '',
        recorrente_id: r.id,
        mes_fatura: carteira.tipo === 'cartao' ? mesFatura(data, carteira.dia_fechamento) : '',
        pessoa: '',
        origem: 'recorrente'
      };
    });
}

/** Parte que grava. Chamada pelo gatilho mensal (sem argumento = mês atual). */
function gerarRecorrentesDoMes(mes) {
  mes = (typeof mes === 'string' && mes) ? mes : mesDe(hojeISO());
  return Repo.comLock(function () {
    const novos = lancamentosRecorrentesDoMes(
      mes,
      Repo.listar('RECORRENTES'),
      Repo.listar('LANCAMENTOS'),
      porId(Repo.listar('CARTEIRAS'))
    );
    if (novos.length) Repo.inserir('LANCAMENTOS', novos);
    return novos.length;
  });
}

/** Nome fixo usado pelo gatilho (ver instalarGatilhos em Setup.gs). */
function gatilhoRecorrentesMensal() {
  const n = gerarRecorrentesDoMes();
  console.log('Recorrentes lançados: ' + n);
}
