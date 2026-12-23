/**
 * Edicao.gs — editar um lançamento já salvo.
 * Simples: troca os campos. Parcela: nome e categoria valem para a compra toda;
 * o valor vale da parcela escolhida em diante; mudar o nº de parcelas cria ou apaga no fim.
 */

/**
 * Parte pura da edição de compra parcelada.
 * @param {Object} compra linha de COMPRAS_PARCELADAS
 * @param {Object[]} parcelas lançamentos da compra
 * @param {Object} alvo a parcela clicada
 * @param {Object} d {descricao, categoria, pessoa, valor, n_parcelas} já conferidos
 * @return {{compra, atualizar: Object[], criar: Object[], apagar: string[]}}
 */
function planejarEdicaoCompra(compra, parcelas, alvo, d, carteira, gerarId) {
  gerarId = gerarId || novoId;
  const n = Number(d.n_parcelas);
  if (!(n >= 1 && n <= 48 && Math.floor(n) === n)) throw new Error('Número de parcelas inválido: ' + d.n_parcelas);
  if (n < Number(alvo.parcela_n)) throw new Error('Esta já é a parcela ' + alvo.parcela_n + '. O total não pode ser menor que isso.');
  const mudouValor = d.valor !== alvo.valor;

  const ordenadas = parcelas.slice().sort(function (a, b) { return a.parcela_n - b.parcela_n; });
  const ultima = ordenadas[ordenadas.length - 1];
  const atualizar = [];
  const apagar = [];
  ordenadas.forEach(function (p) {
    if (p.parcela_n > n) { apagar.push(p.id); return; }
    atualizar.push(Object.assign({}, p, {
      descricao: d.descricao, categoria: d.categoria, pessoa: d.pessoa,
      valor: mudouValor && p.parcela_n >= alvo.parcela_n ? d.valor : p.valor
    }));
  });

  const criar = [];
  for (let k = Number(compra.n_parcelas) + 1; k <= n; k++) {
    const data = addMeses(ultima.data, k - ultima.parcela_n);
    criar.push(Object.assign({}, ultima, {
      id: gerarId(), data: data, parcela_n: k, valor: d.valor,
      descricao: d.descricao, categoria: d.categoria, pessoa: d.pessoa,
      mes_fatura: carteira.tipo === 'cartao' ? mesFatura(data, carteira.dia_fechamento) : '', origem: 'parcela'
    }));
  }

  const finais = atualizar.concat(criar);
  const total = finais.length === n
    ? finais.reduce(function (s, p) { return s + p.valor; }, 0)
    : d.valor * n; // compra importada, sem todas as parcelas na planilha
  return {
    compra: Object.assign({}, compra, {
      descricao: d.descricao, categoria: d.categoria, n_parcelas: n,
      valor_parcela: d.valor, valor_total: arred2(total)
    }),
    atualizar: atualizar, criar: criar, apagar: apagar
  };
}

function editarLancamento(id, d) {
  return Repo.comLock(function () {
    const alvo = Repo.listar('LANCAMENTOS', function (l) { return l.id === id; })[0];
    if (!alvo) throw new Error('Lançamento não encontrado.');
    const carteiras = porId(Repo.listar('CARTEIRAS'));
    const categorias = Repo.listar('CATEGORIAS');

    if (alvo.compra_id) {
      const base = validarLancamento(Object.assign({}, d, { tipo: alvo.tipo, data: alvo.data, carteira_id: alvo.carteira_id }), carteiras, categorias);
      const compra = porId(Repo.listar('COMPRAS_PARCELADAS'))[alvo.compra_id];
      if (!compra) throw new Error('Compra parcelada não encontrada.');
      const parcelas = Repo.listar('LANCAMENTOS', function (l) { return l.compra_id === alvo.compra_id; });
      const plano = planejarEdicaoCompra(compra, parcelas, alvo,
        { descricao: base.descricao, categoria: base.categoria, pessoa: base.pessoa, valor: base.valor, n_parcelas: d.n_parcelas },
        carteiras[alvo.carteira_id]);
      plano.atualizar.forEach(function (p) { Repo.atualizar('LANCAMENTOS', p.id, p); });
      if (plano.apagar.length) Repo.excluirOnde('LANCAMENTOS', function (l) { return plano.apagar.indexOf(l.id) >= 0; });
      Repo.inserir('LANCAMENTOS', plano.criar);
      Repo.atualizar('COMPRAS_PARCELADAS', compra.id, plano.compra);
      registrarAprendizado(base.descricao, base.categoria);
      return true;
    }

    const novo = validarLancamento(Object.assign({}, d, { tipo: alvo.tipo }), carteiras, categorias);
    const n = Number(d.n_parcelas) || 1;
    if (alvo.tipo === 'despesa' && n > 1 && !alvo.recorrente_id) {
      const r = gerarParcelas({
        data_compra: novo.data, descricao: novo.descricao, valor_total: novo.valor,
        n_parcelas: n, categoria: novo.categoria, pessoa: novo.pessoa
      }, carteiras[novo.carteira_id]);
      Repo.inserir('COMPRAS_PARCELADAS', [r.compra]);
      Repo.inserir('LANCAMENTOS', r.lancamentos);
      Repo.excluirOnde('LANCAMENTOS', function (l) { return l.id === id; });
    } else {
      Repo.atualizar('LANCAMENTOS', id, Object.assign(novo, { recorrente_id: alvo.recorrente_id, origem: alvo.origem }));
      if (alvo.recorrente_id && d.proximos) {
        Repo.atualizar('RECORRENTES', alvo.recorrente_id, {
          descricao: novo.descricao, valor: novo.valor, categoria: novo.categoria, carteira_id: novo.carteira_id
        });
      }
    }
    if (novo.categoria) registrarAprendizado(novo.descricao, novo.categoria);
    return true;
  });
}

/**
 * Sugestões para o campo Descrição, das mais usadas para as menos. Pura.
 * Uso nos últimos 6 meses pesa o triplo. Recorrentes ativos ficam de fora (o app já lança sozinho).
 * Datas no fim do nome ("uber casa 03.08") são ignoradas; compra parcelada conta uma vez.
 */
function montarSugestoes(lancamentos, hoje, recorrentes) {
  const fixos = {};
  (recorrentes || []).forEach(function (r) { if (r.ativo) fixos[r.tipo + '|' + normalizarTexto(r.descricao)] = true; });
  const recente = addMeses(hoje, -6);
  const grupos = {};
  const compras = {};
  lancamentos.forEach(function (l) {
    if (l.tipo === 'transferencia' || l.data > hoje) return;
    if (l.compra_id) {
      if (compras[l.compra_id]) return;
      compras[l.compra_id] = true;
    }
    const descricao = l.descricao.replace(/\s+\d{1,2}[.\/]\d{1,2}$/, '');
    const chave = l.tipo + '|' + normalizarTexto(descricao);
    if (fixos[chave] || / SEM NOME$/.test(chave)) return;
    const g = grupos[chave] || (grupos[chave] = { usos: 0, peso: 0, data: '' });
    g.usos++;
    g.peso += l.data >= recente ? 3 : 1;
    if (l.data >= g.data) {
      Object.assign(g, {
        data: l.data, descricao: descricao, tipo: l.tipo, categoria: l.categoria,
        carteira_id: l.carteira_id, valor: l.compra_id ? '' : l.valor
      });
    }
  });
  return Object.keys(grupos).map(function (k) { return grupos[k]; })
    .sort(function (a, b) { return b.peso - a.peso || (a.data < b.data ? 1 : -1); });
}
