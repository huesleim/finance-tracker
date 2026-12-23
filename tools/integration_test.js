// Teste de integração no Node: simula a planilha em memória e roda o fluxo completo pela Api.
// Uso: node tools/integration_test.js
const assert = require('assert');
const { criarApp } = require('./planilha_falsa');

const { ss, ctx, run } = criarApp();

// 1. setup cria tudo e não duplica na segunda vez
run('setup(); setup();');
assert.strictEqual(run("Repo.listar('CATEGORIAS').length"), 13);
assert.strictEqual(run("Repo.listar('CARTEIRAS').length"), 2);
const b = run('api_bootstrap()');
const conta = b.carteiras.find((c) => c.tipo === 'conta');
const cartao = b.carteiras.find((c) => c.tipo === 'cartao');
assert.strictEqual(cartao.dia_fechamento, 2);
assert.strictEqual(cartao.ativa, true);

// 2. despesa no cartão depois do fechamento cai na fatura do mês seguinte e ensina a regra
ctx.d = { tipo: 'despesa', descricao: 'Mercado Livre - Gaita', valor: '38,25', data: '2026-12-05', categoria: 'Lazer', carteira_id: cartao.id };
const l1 = run('api_salvarLancamento(d)');
assert.strictEqual(l1.mes_fatura, '2027-01');
assert.strictEqual(run("api_sugerirCategoria('mercado livre - gaita')"), 'Lazer');

// 3. receita na conta
ctx.d = { tipo: 'receita', descricao: 'Salário', valor: '3000,00', data: '2026-12-05', categoria: 'Salário', carteira_id: conta.id };
run('api_salvarLancamento(d)');

// 4. compra parcelada pela mesma porta
ctx.d = { tipo: 'despesa', descricao: 'Cadeira', valor: '386,28', data: '2026-12-10', categoria: 'Utilitários', carteira_id: cartao.id, n_parcelas: '6' };
run('api_salvarLancamento(d)');
assert.strictEqual(run("Repo.listar('LANCAMENTOS').length"), 8);
assert.strictEqual(run("Repo.listar('COMPRAS_PARCELADAS').length"), 1);

// 5. listas por mês: dezembro só tem o salário; janeiro tem a gaita e a 1ª parcela
const dez = run("api_listarMes('2026-12')");
assert.strictEqual(JSON.stringify(dez.lancamentos.map((l) => l.descricao)), JSON.stringify(['Salário']));
const jan = run("api_listarMes('2027-01')");
assert.strictEqual(jan.lancamentos.length, 2);
assert.strictEqual(jan.totais.despesas, 38.25 + 64.38);
const parcela = jan.lancamentos.find((l) => l.compra_id);
assert.strictEqual(parcela.n_parcelas, 6);
assert.strictEqual(run("api_listarMes('2027-01', '" + conta.id + "')").lancamentos.length, 0);

// 6. transferência fora dos totais
ctx.d = { nome: 'Reserva', tipo: 'conta' };
const reserva = run('api_salvarCarteira(d)');
ctx.d = { tipo: 'transferencia', descricao: 'Guardar', valor: '500', data: '2027-01-09', carteira_id: conta.id, carteira_destino_id: reserva.id };
run('api_salvarLancamento(d)');
const jan2 = run("api_listarMes('2027-01')");
assert.strictEqual(jan2.lancamentos.length, 3);
assert.strictEqual(jan2.totais.despesas, jan.totais.despesas);

// 7. erros de validação chegam com mensagem legível
ctx.d = { tipo: 'despesa', descricao: 'x', valor: '10', data: '2026-12-05', categoria: 'Salário', carteira_id: conta.id };
assert.throws(() => run('api_salvarLancamento(d)'), /é de receita/);

// 8. excluir parcela apaga a compra inteira
const antes = run("Repo.listar('LANCAMENTOS').length");
ctx.idp = parcela.id;
assert.strictEqual(run('api_excluirLancamento(idp)'), 6);
assert.strictEqual(run("Repo.listar('LANCAMENTOS').length"), antes - 6);
assert.strictEqual(run("Repo.listar('COMPRAS_PARCELADAS').length"), 0);

// 9. recorrentes: salvar, lançar no mês, não duplicar, desativar
ctx.d = { tipo: 'despesa', descricao: 'Academia', valor: '90', dia: '31', categoria: 'Saúde e autocuidado', carteira_id: cartao.id, inicio: '2027-01', fim: '' };
const rec = run('api_salvarRecorrente(d)');
assert.strictEqual(run("gerarRecorrentesDoMes('2027-02')"), 1);
assert.strictEqual(run("gerarRecorrentesDoMes('2027-02')"), 0);
const fevRec = run("Repo.listar('LANCAMENTOS', function (l) { return l.recorrente_id; })")[0];
assert.strictEqual(fevRec.data, '2027-02-28');
ctx.idr = rec.id;
run('api_alternarRecorrente(idr, false)');
assert.strictEqual(run("gerarRecorrentesDoMes('2027-03')"), 0);

// 10. carteiras, investimentos, planejados, crédito e home
ctx.d = { nome: 'Nubank', tipo: 'cartao', dia_fechamento: '10', dia_vencimento: '17' };
const nu = run('api_salvarCarteira(d)');
ctx.d = { id: nu.id, nome: 'Nubank roxo', dia_fechamento: '11', dia_vencimento: '18' };
run('api_salvarCarteira(d)');
const nu2 = run("Repo.listar('CARTEIRAS')").find((c) => c.id === nu.id);
assert.deepStrictEqual([nu2.nome, nu2.tipo, nu2.dia_fechamento, nu2.ativa], ['Nubank roxo', 'cartao', 11, true]);
ctx.d = { instituicao: 'Tesouro', nome: 'Selic', tipo_rendimento: 'selic', taxa: '0,11', vencimento: '2031-03-01', aportes: [{ valor: '1.000,00', data: '2026-12-01' }] };
ctx.idi = run('api_salvarInvestimento(d)');
ctx.d = Object.assign({}, ctx.d, { id: ctx.idi, aportes: [{ valor: 1000, data: '2026-12-01' }, { valor: '250,50', data: '2026-12-02' }] });
run('api_salvarInvestimento(d)');
const invs = run("api_resumoCarteiras('2027-01')").investimentos;
assert.deepStrictEqual([invs.length, invs[0].aplicado, invs[0].aportes.length], [1, 1250.5, 2]);
assert.ok(run("api_projetarInvestimento(idi, { selic: '13,75', ipca: 5 })")[12].liquido > 1250.5);
ctx.d = { item: 'Óculos', preco: '900', link: 'https://x.com/a' };
run('api_salvarDesejo(d)');
assert.throws(() => run('api_salvarDesejo(d)'), /já está na lista/);
ctx.d = { item: 'Golpe', preco: '1', link: 'javascript:alert(1)' };
assert.throws(() => run('api_salvarDesejo(d)'), /link precisa/);
run("api_marcarDesejo('oculos', true)");
assert.strictEqual(run('api_planejados()').desejos[0].comprado, true);
ctx.d = { original: 'óculos', item: 'Óculos de sol', preco: '950', link: '' };
run('api_salvarDesejo(d)');
assert.strictEqual(run('api_planejados()').desejos[0].preco, 950);
assert.strictEqual(run("api_excluirDesejo('Óculos de sol')"), 1);
ctx.idc = cartao.id;
const cred = run("api_credito('2027-01', idc)");
assert.strictEqual(cred.vencimento, '2027-01-09');
assert.strictEqual(cred.itens.length, 1);
assert.ok(Array.isArray(run("api_home('2027-01')").previstos));

// 11. editar: simples vira parcelada, parcelada muda de tamanho, recorrente leva a mudança adiante
ctx.d = { tipo: 'despesa', descricao: 'Tênis', valor: '300', data: '2027-03-05', categoria: 'Lazer', carteira_id: cartao.id };
ctx.ide = run('api_salvarLancamento(d)').id;
ctx.d.n_parcelas = '3';
run('api_editarLancamento(ide, d)');
const daCompra = () => run("Repo.listar('LANCAMENTOS')").filter((l) => l.descricao.startsWith('Tênis'));
const json = (v) => JSON.stringify(v);
assert.strictEqual(json(daCompra().map((l) => [l.parcela_n, l.valor, l.mes_fatura])), json([[1, 100, '2027-04'], [2, 100, '2027-05'], [3, 100, '2027-06']]));
ctx.ide = daCompra()[1].id;
ctx.d = { descricao: 'Tênis azul', valor: 100, categoria: 'Roupas e afins', n_parcelas: '4' };
run('api_editarLancamento(ide, d)');
assert.strictEqual(json(daCompra().map((l) => [l.parcela_n, l.categoria, l.mes_fatura]).pop()), json([4, 'Roupas e afins', '2027-07']));
assert.strictEqual(run("Repo.listar('COMPRAS_PARCELADAS')").find((c) => c.descricao === 'Tênis azul').valor_total, 400);
ctx.ide = fevRec.id;
ctx.d = { descricao: 'Academia', valor: '95', data: '2027-02-28', categoria: 'Saúde e autocuidado', carteira_id: cartao.id, proximos: '1' };
run('api_editarLancamento(ide, d)');
assert.strictEqual(run("Repo.listar('RECORRENTES')")[0].valor, 95);
assert.strictEqual(run("Repo.listar('LANCAMENTOS')").find((l) => l.id === fevRec.id).recorrente_id, rec.id);
assert.ok(run('api_sugestoes()').length > 0);

// 12. comprar vários planejados de uma vez
[['Mesa', '100'], ['Cadeira nova', '50,50']].forEach(([item, preco]) => { ctx.d = { item, preco, link: '' }; run('api_salvarDesejo(d)'); });
const nLanc = () => run("Repo.listar('LANCAMENTOS').length");
const antesCompra = nLanc();
ctx.d = { data: '2026-12-20', carteira_id: cartao.id, n_parcelas: 2, itens: [{ item: 'Mesa', valor: '100', categoria: 'Utilitários' }, { item: 'Cadeira nova', valor: '50,50', categoria: '' }] };
assert.throws(() => run('api_comprarDesejos(d)'), /Cadeira nova: Escolha uma categoria/);
assert.strictEqual(nLanc(), antesCompra, 'erro em um item não grava nenhum');
ctx.d.itens[1].categoria = 'Utilitários';
run('api_comprarDesejos(d)');
assert.strictEqual(nLanc(), antesCompra + 4);
assert.strictEqual(run('api_planejados()').desejos.filter((x) => x.comprado).length, 2);
assert.throws(() => run('api_comprarDesejos(d)'), /não está mais na lista/);
run("api_salvarTema('naval')");
assert.strictEqual(run('api_bootstrap()').tema, 'naval');

// 13. cabeçalho mexido à mão é detectado
ss.abas.REGRAS._linhas[0][1] = 'MODO';
assert.throws(() => run("Repo.listar('REGRAS')"), /Cabeçalho de REGRAS mudou/);

console.log('integração: todos os passos ok');
