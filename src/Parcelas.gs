/**
 * Parcelas.gs — transforma uma compra parcelada em N lançamentos.
 * A parcela k tem a data da compra + (k-1) meses; o mês da fatura sai dessa data.
 * O arredondamento vai na última parcela, para a soma bater com o total.
 */

/**
 * @param {Object} dados {data_compra, descricao, valor_total, n_parcelas, carteira_id, categoria, pessoa}
 * @param {Object} carteira a carteira (precisa de tipo e dia_fechamento)
 * @param {Function} gerarId opcional, para testes
 * @return {{compra: Object, lancamentos: Object[]}}
 */
function gerarParcelas(dados, carteira, gerarId) {
  gerarId = gerarId || novoId;
  const n = Number(dados.n_parcelas);
  const total = arred2(dados.valor_total);
  if (!(n >= 1 && n <= 48 && Math.floor(n) === n)) throw new Error('Número de parcelas inválido: ' + dados.n_parcelas);
  if (!(total > 0)) throw new Error('Valor total precisa ser maior que zero.');

  const valorParcela = arred2(total / n);
  const compra = {
    id: gerarId(),
    data_compra: dados.data_compra,
    descricao: dados.descricao,
    valor_total: total,
    n_parcelas: n,
    valor_parcela: valorParcela,
    carteira_id: carteira.id,
    categoria: dados.categoria
  };

  const lancamentos = [];
  for (let k = 1; k <= n; k++) {
    const data = addMeses(dados.data_compra, k - 1);
    const valor = k < n ? valorParcela : arred2(total - valorParcela * (n - 1));
    lancamentos.push({
      id: gerarId(),
      data: data,
      descricao: dados.descricao,
      valor: valor,
      tipo: 'despesa',
      categoria: dados.categoria,
      carteira_id: carteira.id,
      carteira_destino_id: '',
      compra_id: compra.id,
      parcela_n: k,
      recorrente_id: '',
      mes_fatura: carteira.tipo === 'cartao' ? mesFatura(data, carteira.dia_fechamento) : '',
      pessoa: dados.pessoa || '',
      origem: 'parcela'
    });
  }
  return { compra: compra, lancamentos: lancamentos };
}
