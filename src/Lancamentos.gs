/**
 * Lancamentos.gs — criar, listar e excluir lançamentos.
 * validarLancamento é pura (testável); o resto usa o Repo.
 */

/**
 * Confere e normaliza os dados vindos da tela. Lança Error com mensagem legível.
 * @param {Object} d {data, descricao, valor, tipo, categoria, carteira_id, carteira_destino_id, pessoa}
 * @param {Object} carteirasPorId
 * @param {Object[]} categorias linhas de CATEGORIAS
 */
function validarLancamento(d, carteirasPorId, categorias) {
  const tipo = String(d.tipo || '');
  if (TIPOS_LANCAMENTO.indexOf(tipo) < 0) throw new Error('Tipo inválido: ' + d.tipo);

  const descricao = String(d.descricao || '').trim();
  if (!descricao) throw new Error('Preencha a descrição.');

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.data || ''))) throw new Error('Data inválida: ' + d.data);

  const valor = arred2(parseValor(d.valor));
  if (!(valor > 0)) throw new Error('O valor precisa ser maior que zero.');

  const carteira = carteirasPorId[d.carteira_id];
  if (!carteira) throw new Error('Escolha uma carteira.');

  // Cartão só recebe compra. Entrada e transferência ficam nas outras carteiras.
  if (carteira.tipo === 'cartao' && tipo !== 'despesa') throw new Error('No cartão de crédito só dá para lançar despesa.');

  let categoria = '';
  let destino = '';
  if (tipo === 'transferencia') {
    destino = carteirasPorId[d.carteira_destino_id];
    if (!destino) throw new Error('Escolha a carteira de destino.');
    if (destino.tipo === 'cartao') throw new Error('Não dá para transferir para o cartão de crédito.');
    if (destino.id === carteira.id) throw new Error('Origem e destino são a mesma carteira.');
  } else {
    const cat = categorias.filter(function (c) { return c.nome === d.categoria; })[0];
    if (!cat) throw new Error('Escolha uma categoria.');
    if (cat.tipo !== tipo) throw new Error('A categoria "' + cat.nome + '" é de ' + cat.tipo + '.');
    categoria = cat.nome;
  }

  return {
    data: d.data,
    descricao: descricao,
    valor: valor,
    tipo: tipo,
    categoria: categoria,
    carteira_id: carteira.id,
    carteira_destino_id: destino ? destino.id : '',
    compra_id: '',
    parcela_n: '',
    recorrente_id: '',
    mes_fatura: carteira.tipo === 'cartao' ? mesFatura(d.data, carteira.dia_fechamento) : '',
    pessoa: String(d.pessoa || '').trim(),
    origem: 'manual'
  };
}

/** Totais do mês. Transferências ficam fora. */
function totaisDoMes(lancamentos) {
  const t = { receitas: 0, despesas: 0, porCategoria: {} };
  lancamentos.forEach(function (l) {
    if (l.tipo === 'receita') t.receitas += l.valor;
    if (l.tipo === 'despesa') {
      t.despesas += l.valor;
      t.porCategoria[l.categoria] = arred2((t.porCategoria[l.categoria] || 0) + l.valor);
    }
  });
  t.receitas = arred2(t.receitas);
  t.despesas = arred2(t.despesas);
  t.restante = arred2(t.receitas - t.despesas);
  return t;
}

function criarLancamento(dados) {
  return Repo.comLock(function () {
    const lanc = validarLancamento(dados, porId(Repo.listar('CARTEIRAS')), Repo.listar('CATEGORIAS'));
    lanc.id = novoId();
    Repo.inserir('LANCAMENTOS', [lanc]);
    if (lanc.categoria) registrarAprendizado(lanc.descricao, lanc.categoria);
    return lanc;
  });
}

function criarCompraParcelada(dados) {
  return Repo.comLock(function () {
    const carteiras = porId(Repo.listar('CARTEIRAS'));
    // Reaproveita a validação do lançamento simples para descrição, data, carteira e categoria.
    const base = validarLancamento({
      tipo: 'despesa', descricao: dados.descricao, data: dados.data_compra, valor: dados.valor_total,
      categoria: dados.categoria, carteira_id: dados.carteira_id, pessoa: dados.pessoa
    }, carteiras, Repo.listar('CATEGORIAS'));

    const r = gerarParcelas({
      data_compra: base.data, descricao: base.descricao, valor_total: base.valor,
      n_parcelas: dados.n_parcelas, categoria: base.categoria, pessoa: base.pessoa
    }, carteiras[base.carteira_id]);

    Repo.inserir('COMPRAS_PARCELADAS', [r.compra]);
    Repo.inserir('LANCAMENTOS', r.lancamentos);
    registrarAprendizado(base.descricao, base.categoria);
    return r;
  });
}

/** Lista do mês: cartão pelo mês da fatura, o resto pela data. Mais recentes primeiro. */
function listarMes(mes, carteiraId) {
  const lancs = Repo.listar('LANCAMENTOS', function (l) {
    return mesReferencia(l) === mes && (!carteiraId || l.carteira_id === carteiraId || l.carteira_destino_id === carteiraId);
  });
  const compras = porId(Repo.listar('COMPRAS_PARCELADAS'));
  lancs.forEach(function (l) {
    if (l.compra_id && compras[l.compra_id]) l.n_parcelas = compras[l.compra_id].n_parcelas;
  });
  lancs.sort(function (a, b) { return a.data < b.data ? 1 : a.data > b.data ? -1 : 0; });
  return { lancamentos: lancs, totais: totaisDoMes(lancs) };
}

/** Exclui um lançamento. Se for parcela, exclui a compra inteira (todas as parcelas). */
function excluirLancamento(id) {
  return Repo.comLock(function () {
    const alvo = Repo.listar('LANCAMENTOS', function (l) { return l.id === id; })[0];
    if (!alvo) throw new Error('Lançamento não encontrado.');
    if (alvo.compra_id) {
      const n = Repo.excluirOnde('LANCAMENTOS', function (l) { return l.compra_id === alvo.compra_id; });
      Repo.excluirOnde('COMPRAS_PARCELADAS', function (c) { return c.id === alvo.compra_id; });
      return n;
    }
    return Repo.excluirOnde('LANCAMENTOS', function (l) { return l.id === id; });
  });
}
