/**
 * Carteiras.gs — resumo por carteira e cadastro de carteiras.
 * Sem saldo: só entradas e saídas do mês.
 */

function resumoCarteiras(mes) {
  const lancs = Repo.listar('LANCAMENTOS', function (l) { return mesReferencia(l) === mes; });
  const carteiras = Repo.listar('CARTEIRAS', function (c) { return c.ativa; }).map(function (c) {
    const t = totaisDoMes(lancs.filter(function (l) { return l.carteira_id === c.id; }));
    c.entradas = t.receitas;
    c.saidas = t.despesas;
    return c;
  });

  return { carteiras: carteiras, investimentos: listarInvestimentos() };
}

/** Confere os dados de uma carteira. Pura. */
function validarCarteira(d) {
  const nome = String(d.nome || '').trim();
  if (!nome) throw new Error('Dê um nome para a carteira.');
  if (TIPOS_CARTEIRA.indexOf(d.tipo) < 0) throw new Error('Tipo de carteira inválido: ' + d.tipo);
  const c = { nome: nome, tipo: d.tipo, dia_fechamento: '', dia_vencimento: '' };
  if (d.tipo === 'cartao') {
    ['dia_fechamento', 'dia_vencimento'].forEach(function (k) {
      const dia = Number(d[k]);
      if (!(dia >= 1 && dia <= 31 && Math.floor(dia) === dia)) throw new Error('Informe os dias de fechamento e vencimento (1 a 31).');
      c[k] = dia;
    });
  }
  return c;
}

/** Cria, ou atualiza quando vem com id. O tipo não muda depois de criada. */
function salvarCarteira(d) {
  return Repo.comLock(function () {
    if (!d.id) {
      const nova = validarCarteira(d);
      nova.id = novoId();
      nova.ativa = true;
      Repo.inserir('CARTEIRAS', [nova]);
      return nova;
    }
    const atual = porId(Repo.listar('CARTEIRAS'))[d.id];
    if (!atual) throw new Error('Carteira não encontrada.');
    const c = validarCarteira(Object.assign({}, d, { tipo: atual.tipo }));
    Repo.atualizar('CARTEIRAS', d.id, c);
    return c;
  });
}
