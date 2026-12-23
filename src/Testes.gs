/**
 * Testes.gs — testes das funções puras. Rodar rodarTestes() no editor
 * (ou `node tools/run_tests.js` no PC). Não toca na planilha.
 */

function rodarTestes() {
  let ok = 0;
  const falhas = [];
  function igual(obtido, esperado, nome) {
    const a = JSON.stringify(obtido), b = JSON.stringify(esperado);
    if (a === b) ok++; else falhas.push(nome + ': esperado ' + b + ', obtido ' + a);
  }
  function lanca(fn, trecho, nome) {
    try { fn(); falhas.push(nome + ': deveria lançar erro'); }
    catch (e) { if (String(e.message).indexOf(trecho) >= 0) ok++; else falhas.push(nome + ': erro errado: ' + e.message); }
  }
  let seq = 0;
  const ids = function () { return 'id' + (++seq); };

  // Util
  igual(normalizarTexto('  Mercado  Livre - Cadeira '), 'MERCADO LIVRE - CADEIRA', 'normalizar espaços');
  igual(normalizarTexto("l'occitane Ótica"), "L'OCCITANE OTICA", 'normalizar acentos');
  igual(parseValor('1.234,56'), 1234.56, 'parseValor milhar');
  igual(parseValor('12,5'), 12.5, 'parseValor vírgula');
  igual(parseValor('R$ 45,00'), 45, 'parseValor com R$');
  lanca(function () { parseValor('abc'); }, 'Valor inválido', 'parseValor inválido');
  igual(arred2(1.005), 1.01, 'arred2 1.005');
  igual(addMeses('2027-01-31', 1), '2027-02-28', 'addMeses limita o dia');
  igual(addMeses('2026-12-15', 2), '2027-02-15', 'addMeses vira o ano');
  igual(somarMeses('2026-12', 1), '2027-01', 'somarMeses');
  igual(dataNoMes('2028-02', 31), '2028-02-29', 'dataNoMes bissexto');

  // Fatura (cartão atual: fecha 2, vence 9)
  igual(mesFatura('2026-12-02', 2), '2026-12', 'fatura no dia do fechamento');
  igual(mesFatura('2026-12-03', 2), '2027-01', 'fatura depois do fechamento');
  igual(mesFatura('2026-12-31', 2), '2027-01', 'fatura fim de ano');
  igual(vencimentoFatura('2027-01', 9), '2027-01-09', 'vencimento');
  igual(mesReferencia({ data: '2026-12-05', mes_fatura: '2027-01' }), '2027-01', 'referência cartão');
  igual(mesReferencia({ data: '2026-12-05', mes_fatura: '' }), '2026-12', 'referência conta');

  // Parcelas
  const cartao = { id: 'c1', tipo: 'cartao', dia_fechamento: 2 };
  const conta = { id: 'k1', tipo: 'conta' };
  const p = gerarParcelas({ data_compra: '2026-12-05', descricao: 'Cadeira', valor_total: 100, n_parcelas: 3, categoria: 'Utilitários' }, cartao, ids);
  igual(p.lancamentos.map(function (l) { return l.valor; }), [33.33, 33.33, 33.34], 'parcelas somam o total');
  igual(p.lancamentos.map(function (l) { return l.mes_fatura; }), ['2027-01', '2027-02', '2027-03'], 'parcelas mês da fatura');
  igual(p.lancamentos.map(function (l) { return l.parcela_n; }), [1, 2, 3], 'parcelas numeradas');
  igual(p.lancamentos[0].compra_id, p.compra.id, 'parcela aponta para a compra');
  igual(gerarParcelas({ data_compra: '2026-12-05', descricao: 'x', valor_total: 50, n_parcelas: 2, categoria: 'Lazer' }, conta, ids).lancamentos[1].mes_fatura, '', 'parcela fora do cartão sem fatura');
  lanca(function () { gerarParcelas({ data_compra: '2026-12-05', valor_total: 10, n_parcelas: 0 }, cartao, ids); }, 'parcelas inválido', 'parcelas zero');

  // Recorrentes
  const recs = [
    { id: 'r1', descricao: 'Academia', valor: 90, tipo: 'despesa', categoria: 'Saúde e autocuidado', carteira_id: 'c1', dia: 31, inicio: '2026-01', fim: '', ativo: true },
    { id: 'r2', descricao: 'Curso', valor: 300, tipo: 'despesa', categoria: 'Educação', carteira_id: 'k1', dia: 10, inicio: '2026-01', fim: '2026-12', ativo: true },
    { id: 'r3', descricao: 'Desligado', valor: 10, tipo: 'despesa', categoria: 'Lazer', carteira_id: 'k1', dia: 1, inicio: '', fim: '', ativo: false },
    { id: 'r4', descricao: 'Salário', valor: 3000, tipo: 'receita', categoria: 'Salário', carteira_id: 'k1', dia: 5, inicio: '2027-03', fim: '', ativo: true }
  ];
  const carts = { c1: cartao, k1: conta };
  const fev = lancamentosRecorrentesDoMes('2027-02', recs, [], carts, ids);
  igual(fev.map(function (l) { return l.recorrente_id; }), ['r1'], 'recorrentes: fim, início e inativo respeitados');
  igual(fev[0].data, '2027-02-28', 'recorrente dia 31 em fevereiro');
  igual(fev[0].mes_fatura, '2027-03', 'recorrente no cartão tem fatura');
  igual(lancamentosRecorrentesDoMes('2027-02', recs, fev, carts, ids).length, 0, 'recorrentes idempotentes');
  igual(lancamentosRecorrentesDoMes('2026-12', recs, [], carts, ids).length, 2, 'recorrente com fim no próprio mês entra');

  // Regras
  const regras = [
    { padrao: 'MERCADO LIVRE', modo: 'contem', categoria: 'Utilitários', origem: 'manual', usos: 0 },
    { padrao: 'MERCADO LIVRE - GAITA', modo: 'igual', categoria: 'Lazer', origem: 'aprendida', usos: 1 },
    { padrao: 'UBER', modo: 'contem', categoria: 'Essenciais', origem: 'manual', usos: 0 },
    { padrao: 'UBER EATS', modo: 'contem', categoria: 'Lazer', origem: 'manual', usos: 0 }
  ];
  igual(sugerirCategoria('Mercado Livre - Gaita', regras).categoria, 'Lazer', 'igual vence contém');
  igual(sugerirCategoria('mercado livre - cadeira', regras).categoria, 'Utilitários', 'contém pega o resto');
  igual(sugerirCategoria('Uber Eats sexta', regras).categoria, 'Lazer', 'contém mais longo vence');
  igual(sugerirCategoria('Padaria', regras), null, 'sem regra');
  igual(aprenderRegra('Padaria do Zé', 'Essenciais', regras, '2026-12-10').acao, 'criar', 'aprender cria');
  const upd = aprenderRegra('mercado livre - gaita', 'Presentes', regras, '2026-12-10');
  igual([upd.acao, upd.regra.categoria, upd.regra.usos], ['atualizar', 'Presentes', 2], 'aprender atualiza e conta uso');

  // Validação de lançamento
  const cats = [{ nome: 'Lazer', tipo: 'despesa' }, { nome: 'Salário', tipo: 'receita' }];
  const v = validarLancamento({ tipo: 'despesa', descricao: ' Cinema ', data: '2026-12-05', valor: '45,90', categoria: 'Lazer', carteira_id: 'c1' }, carts, cats);
  igual([v.descricao, v.valor, v.mes_fatura], ['Cinema', 45.9, '2027-01'], 'valida despesa no cartão');
  const t = validarLancamento({ tipo: 'transferencia', descricao: 'Reserva', data: '2027-01-09', valor: 500, carteira_id: 'k1', carteira_destino_id: 'k2' }, Object.assign({ k2: { id: 'k2', tipo: 'conta' } }, carts), cats);
  igual([t.categoria, t.mes_fatura, t.carteira_destino_id], ['', '', 'k2'], 'transferência sem categoria e sem fatura');
  lanca(function () { validarLancamento({ tipo: 'receita', descricao: 'x', data: '2026-12-05', valor: 1, categoria: 'Lazer', carteira_id: 'k1' }, carts, cats); }, 'é de despesa', 'categoria do tipo errado');
  lanca(function () { validarLancamento({ tipo: 'despesa', descricao: 'x', data: '05/12/2026', valor: 1, categoria: 'Lazer', carteira_id: 'k1' }, carts, cats); }, 'Data inválida', 'data fora do formato');
  lanca(function () { validarLancamento({ tipo: 'transferencia', descricao: 'x', data: '2026-12-05', valor: 1, carteira_id: 'k1', carteira_destino_id: 'k1' }, carts, cats); }, 'mesma carteira', 'transferência para si');

  // Projeção das faturas (fecha dia 2)
  const cc = { id: 'cc', tipo: 'cartao', dia_fechamento: 2, dia_vencimento: 9 };
  const cps = [{ id: 'a', descricao: 'Shein', n_parcelas: 4, carteira_id: 'cc' }, { id: 'b', descricao: 'Fone', n_parcelas: 3, carteira_id: 'cc' }];
  const parc = function (c, n, mes, v) { return { carteira_id: 'cc', tipo: 'despesa', compra_id: c, parcela_n: n, descricao: c, valor: v, data: mes + '-01', mes_fatura: mes }; };
  const lcs = [parc('a', 4, '2026-12', 30), parc('b', 2, '2026-12', 80), parc('b', 3, '2027-01', 80)];
  const rcs = [{ id: 'r', descricao: 'Academia', valor: 90, tipo: 'despesa', carteira_id: 'cc', dia: 1, inicio: '2026-12', fim: '', ativo: true }];
  const proj = projetarFaturas('2026-12', '2026-12', cc, lcs, cps, rcs);
  igual(proj.map(function (p) { return [p.mes, p.total, p.diferenca]; }),
    [['2026-12', 200, 0], ['2027-01', 170, -30], ['2027-02', 90, -80]], 'projeção soma parcelas e recorrentes');
  igual(proj.map(function (p) { return p.itens.map(function (x) { return x.restantes; }); }), [[0, 1, ''], [0, ''], ['']], 'projeção diz quantas faturas faltam');
  const jaLancado = lcs.concat([{ carteira_id: 'cc', tipo: 'despesa', recorrente_id: 'r', descricao: 'Academia', valor: 90, data: '2026-12-01', mes_fatura: '2026-12' }]);
  igual(projetarFaturas('2026-12', '2026-12', cc, jaLancado, cps, rcs)[0].total, 200, 'recorrente já lançado não conta duas vezes');
  const aposFechar = projetarFaturas('2026-12', '2026-12', cc, lcs, cps, [Object.assign({}, rcs[0], { dia: 15 })]);
  igual(aposFechar.map(function (p) { return p.total; }), [110, 170, 90], 'recorrente após o fechamento cai na fatura seguinte');
  igual(parcelasEmAberto('2026-12', 'cc', lcs, cps).map(function (p) { return [p.descricao, p.falta, p.termina]; }),
    [['a', 30, '2026-12'], ['b', 160, '2027-01']], 'parcelas em aberto');

  // Carteiras
  igual(validarCarteira({ nome: ' Itaú ', tipo: 'conta', dia_fechamento: '5' }), { nome: 'Itaú', tipo: 'conta', dia_fechamento: '', dia_vencimento: '' }, 'conta não tem fechamento');
  lanca(function () { validarCarteira({ nome: 'Nu', tipo: 'cartao' }); }, 'fechamento e vencimento', 'cartão exige os dias');

  // Cartão só aceita despesa
  lanca(function () { validarLancamento({ tipo: 'receita', descricao: 'x', data: '2026-12-05', valor: 1, categoria: 'Salário', carteira_id: 'c1' }, carts, cats); }, 'só dá para lançar despesa', 'receita no cartão');
  lanca(function () { validarLancamento({ tipo: 'transferencia', descricao: 'x', data: '2026-12-05', valor: 1, carteira_id: 'k1', carteira_destino_id: 'c1' }, carts, cats); }, 'transferir para o cartão', 'transferência para o cartão');

  // Edição de compra parcelada
  const cp = { id: 'q', n_parcelas: 3, descricao: 'Fone', categoria: 'Lazer', valor_parcela: 10, valor_total: 30 };
  const ps = [1, 2, 3].map(function (k) { return { id: 'p' + k, compra_id: 'q', parcela_n: k, valor: 10, data: '2026-1' + (k - 1) + '-01', mes_fatura: '2026-1' + (k - 1), descricao: 'Fone', categoria: 'Lazer', pessoa: '' }; });
  const ed = function (d) { return planejarEdicaoCompra(cp, ps, ps[1], Object.assign({ descricao: 'Fone', categoria: 'Lazer', pessoa: '', valor: 10, n_parcelas: 3 }, d), cc, function () { return 'novo'; }); };
  const e5 = ed({ n_parcelas: 5 });
  igual([e5.criar.map(function (p) { return [p.parcela_n, p.mes_fatura]; }), e5.compra.valor_total], [[[4, '2027-01'], [5, '2027-02']], 50], 'aumentar parcelas cria no fim');
  const e2 = ed({ n_parcelas: 2 });
  igual([e2.apagar, e2.compra.valor_total], [['p3'], 20], 'diminuir parcelas apaga do fim');
  igual(ed({ valor: 12 }).atualizar.map(function (p) { return p.valor; }), [10, 12, 12], 'valor novo vale da parcela clicada em diante');
  igual(ed({ descricao: 'Fone JBL' }).atualizar.map(function (p) { return p.descricao; }), ['Fone JBL', 'Fone JBL', 'Fone JBL'], 'nome vale para todas');
  lanca(function () { ed({ n_parcelas: 1 }); }, 'já é a parcela 2', 'não corta a parcela atual');

  // Sugestões
  const sg = montarSugestoes([
    { tipo: 'despesa', descricao: 'uber casa 03.08', data: '2026-08-01', valor: 13, categoria: 'Lazer', carteira_id: 'k1' },
    { tipo: 'despesa', descricao: 'Uber Casa', data: '2026-09-01', valor: 15, categoria: 'Mobilidade', carteira_id: 'k1' },
    { tipo: 'despesa', descricao: 'Cinema', data: '2026-10-01', valor: 30, categoria: 'Lazer', carteira_id: 'k1' },
    { tipo: 'despesa', descricao: 'Futuro', data: '2027-10-01', valor: 30, categoria: 'Lazer', carteira_id: 'k1' }
  ], '2026-12-20');
  igual(sg.map(function (x) { return [x.descricao, x.usos, x.categoria, x.valor]; }), [['Uber Casa', 2, 'Mobilidade', 15], ['Cinema', 1, 'Lazer', 30]], 'sugestões: mais usadas primeiro, com a categoria mais recente');

  // Investimentos
  igual([180, 181, 360, 361, 720, 721].map(aliquotaIR), [0.225, 0.2, 0.2, 0.175, 0.175, 0.15], 'faixas do IR');
  igual([1, 29, 30].map(aliquotaIOF), [0.96, 0.03, 0], 'IOF zera em 30 dias');
  const pj = projetarInvestimento({ tipo_rendimento: 'prefixado', taxa: 10 }, [{ data: '2026-01-01', valor: 1000 }], '2026-01-01', { selic: 13.75, ipca: 5 }, 12);
  igual([pj[12].bruto, pj[12].ir, pj[12].liquido, pj[12].custodia], [1100, 17.5, 1082.5, 0], 'prefixado 10% em 1 ano, IR de 17,5%');
  igual(projetarInvestimento({ tipo_rendimento: 'selic', taxa: 0.11, vencimento: '2026-06-01' }, [{ data: '2026-01-01', valor: 1000 }], '2026-01-01', { selic: 13.75, ipca: 5 }, 12).length, 6, 'projeção para no vencimento');
  igual(arred2(taxaAnual({ tipo_rendimento: 'selic', taxa: 0.11 }, { selic: 13.75 }) * 100), 13.78, 'Selic + 0,11%');

  // Totais
  const tot = totaisDoMes([
    { tipo: 'receita', valor: 3000, categoria: 'Salário' },
    { tipo: 'despesa', valor: 100, categoria: 'Essenciais' },
    { tipo: 'despesa', valor: 45.9, categoria: 'Lazer' },
    { tipo: 'transferencia', valor: 500, categoria: '' }
  ]);
  igual([tot.receitas, tot.despesas, tot.restante], [3000, 145.9, 2854.1], 'totais ignoram transferência');

  const resumo = ok + ' ok, ' + falhas.length + ' falha(s)';
  console.log(resumo + (falhas.length ? '\n- ' + falhas.join('\n- ') : ''));
  return { ok: ok, falhas: falhas };
}
