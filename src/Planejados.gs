/**
 * Planejados.gs — compras futuras (aba DESEJOS).
 * A aba não tem id: o nome do item é a chave, por isso não pode repetir.
 */

function mesmoItem(nome) {
  const alvo = normalizarTexto(nome);
  return function (x) { return normalizarTexto(x.item) === alvo; };
}

function salvarDesejo(d) {
  const item = String(d.item || '').trim();
  if (!item) throw new Error('Preencha o nome do item.');
  const preco = arred2(parseValor(d.preco));
  if (!(preco > 0)) throw new Error('O preço precisa ser maior que zero.');
  const link = String(d.link || '').trim();
  if (link && !/^https?:\/\/\S+$/i.test(link)) throw new Error('O link precisa começar com http:// ou https://.');
  return Repo.comLock(function () {
    const original = String(d.original || '');
    const mudouNome = normalizarTexto(original) !== normalizarTexto(item);
    if (mudouNome && Repo.listar('DESEJOS', mesmoItem(item)).length) throw new Error('"' + item + '" já está na lista.');
    if (original) return Repo.atualizarOnde('DESEJOS', mesmoItem(original), { item: item, preco: preco, link: link });
    const novo = { item: item, preco: preco, link: link, comprado: false };
    Repo.inserir('DESEJOS', [novo]);
    return novo;
  });
}

/** Lista + o que a tela precisa para mostrar o impacto de cada compra no mês e nas próximas faturas. */
function resumoPlanejados() {
  const hoje = hojeISO();
  const mes = mesDe(hoje);
  const r = { desejos: Repo.listar('DESEJOS'), mes: mes, restante: listarMes(mes, '').totais.restante, cartao: null, projecao: [] };
  const cartao = Repo.listar('CARTEIRAS', function (c) { return c.ativa && c.tipo === 'cartao'; })[0];
  if (cartao) {
    r.cartao = cartao;
    r.primeiraFatura = mesFatura(hoje, cartao.dia_fechamento);
    r.projecao = projetarFaturas(mes, mes, cartao, Repo.listar('LANCAMENTOS'), Repo.listar('COMPRAS_PARCELADAS'), Repo.listar('RECORRENTES'))
      .map(function (p) { return { mes: p.mes, total: p.total }; });
  }
  return r;
}

function marcarDesejo(item, comprado) {
  return Repo.comLock(function () {
    return Repo.atualizarOnde('DESEJOS', mesmoItem(item), { comprado: !!comprado });
  });
}

function excluirDesejo(item) {
  return Repo.comLock(function () { return Repo.excluirOnde('DESEJOS', mesmoItem(item)); });
}

/**
 * Compra um ou mais itens de uma vez: um lançamento (ou uma compra parcelada) por item,
 * e todos saem da lista. Confere tudo antes de gravar qualquer coisa.
 * @param {Object} d {data, carteira_id, n_parcelas, itens: [{item, valor, categoria}]}
 */
function comprarDesejos(d) {
  const n = Number(d.n_parcelas) || 1;
  const itens = d.itens || [];
  if (!itens.length) throw new Error('Escolha pelo menos um item.');
  return Repo.comLock(function () {
    const carteiras = porId(Repo.listar('CARTEIRAS'));
    const categorias = Repo.listar('CATEGORIAS');
    const desejos = Repo.listar('DESEJOS', function (x) { return !x.comprado; });
    const compras = [];
    let lancamentos = [];
    itens.forEach(function (i) {
      if (!desejos.filter(mesmoItem(i.item)).length) throw new Error('"' + i.item + '" não está mais na lista.');
      let base;
      try {
        base = validarLancamento({
          tipo: 'despesa', descricao: i.item, data: d.data, valor: i.valor, categoria: i.categoria, carteira_id: d.carteira_id
        }, carteiras, categorias);
      } catch (e) { throw new Error(i.item + ': ' + e.message); }
      if (n > 1) {
        const r = gerarParcelas({
          data_compra: base.data, descricao: base.descricao, valor_total: base.valor, n_parcelas: n, categoria: base.categoria
        }, carteiras[base.carteira_id]);
        compras.push(r.compra);
        lancamentos = lancamentos.concat(r.lancamentos);
      } else {
        base.id = novoId();
        lancamentos.push(base);
      }
    });
    Repo.inserir('COMPRAS_PARCELADAS', compras);
    Repo.inserir('LANCAMENTOS', lancamentos);
    itens.forEach(function (i) {
      Repo.atualizarOnde('DESEJOS', mesmoItem(i.item), { comprado: true });
      registrarAprendizado(i.item, i.categoria);
    });
    return itens.length;
  });
}
