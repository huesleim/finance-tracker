// Roteiro de teste do card "Publicar o Web App e testar no celular": um teste por item.
// "Hoje" é 10/12/2026. O cartão padrão fecha dia 2 e vence dia 9.
const { test, expect } = require('./app');

const CARTAO = 'Cartão de crédito';
const reais = (texto) => new RegExp('R\\$\\s' + texto.replace('.', '\\.'));

test('01 despesa no cartão em 05/12 aparece em janeiro, não em dezembro', async ({ app }) => {
  await app.lancar({ descricao: 'Tênis', valor: '200,00', data: '2026-12-05', carteira: CARTAO, categoria: 'Lazer' });
  await expect(app.lista).not.toContainText('Tênis');
  await expect(app.saidas).toHaveText(reais('0,00'));
  await app.irParaMes('jan');
  await expect(app.lista).toContainText('Tênis');
  await expect(app.saidas).toHaveText(reais('200,00'));
});

test('02 despesa no cartão em 02/12, dia do fechamento, aparece em dezembro', async ({ app }) => {
  await app.lancar({ descricao: 'Farmácia', valor: '45,90', data: '2026-12-02', carteira: CARTAO, categoria: 'Saúde e autocuidado' });
  await expect(app.lista).toContainText('Farmácia');
  await expect(app.saidas).toHaveText(reais('45,90'));
  await app.irParaMes('jan');
  await expect(app.lista).not.toContainText('Farmácia');
});

test('03 receita na conta entra em Entradas e no Restante', async ({ app }) => {
  await app.lancar({ tipo: 'Receita', descricao: 'Salário', valor: '3.000,00', data: '2026-12-05', carteira: 'Conta', categoria: 'Salário' });
  await expect(app.page.locator('#totReceitas')).toHaveText(reais('3.000,00'));
  await expect(app.page.locator('#totRestante')).toHaveText(reais('3.000,00'));
  await expect(app.saidas).toHaveText(reais('0,00'));
});

test('04 compra em 3x grava 3 linhas, uma por fatura, e a soma bate com o total', async ({ app }) => {
  await app.lancar({ descricao: 'Fone', valor: '100,00', data: '2026-12-05', carteira: CARTAO, categoria: 'Utilitários', parcelas: 3 });
  const linhas = app.tabela('LANCAMENTOS');
  expect(linhas.map((l) => l.mes_fatura)).toEqual(['2027-01', '2027-02', '2027-03']);
  expect(linhas.reduce((s, l) => s + Math.round(l.valor * 100), 0)).toBe(10000);
  for (const [i, mes] of ['jan', 'fev', 'mar'].entries()) {
    await app.irParaMes(mes);
    await expect(app.fixos).toContainText(`parcela ${i + 1} de 3`);
  }
});

test('05 excluir uma parcela apaga as três', async ({ app }) => {
  await app.lancar({ descricao: 'Fone', valor: '100,00', data: '2026-12-05', carteira: CARTAO, categoria: 'Utilitários', parcelas: 3 });
  await app.irParaMes('fev');
  await app.fixos.getByRole('button', { name: /Fone/ }).click();
  await app.form.getByRole('button', { name: 'Excluir' }).click();
  await expect(app.page.locator('#textoConfirma')).toContainText('todas as parcelas');
  await app.page.locator('#btnConfirma').click();
  await expect(app.page.locator('#toast')).toHaveText('Excluído.');
  await expect(app.fixos).not.toContainText('Fone');
  expect(app.tabela('LANCAMENTOS')).toHaveLength(0);
  expect(app.tabela('COMPRAS_PARCELADAS')).toHaveLength(0);
});

test('06 transferência aparece na lista, não muda Saídas e não aceita cartão', async ({ app }) => {
  await app.page.getByRole('button', { name: 'Carteiras' }).click();
  await app.page.getByRole('button', { name: 'Nova carteira' }).click();
  await app.page.locator('#formCart [name=nome]').fill('Reserva');
  await app.page.locator('#formCart').getByRole('button', { name: 'Salvar' }).click();
  await expect(app.page.locator('#tela-carteira')).toContainText('Reserva');
  await app.page.getByRole('button', { name: 'Início' }).click();

  await app.lancar({ tipo: 'Transferência', descricao: 'Guardar', valor: '500,00', data: '2026-12-09', carteira: 'Conta', destino: 'Reserva' });
  await expect(app.lista).toContainText('Guardar');
  await expect(app.lista).toContainText('Conta → Reserva');
  await expect(app.saidas).toHaveText(reais('0,00'));

  await app.abrirFormulario('Transferência');
  await expect(app.form.locator('[name=carteira_destino_id] option', { hasText: CARTAO })).toHaveCount(0);
});

test('07 categoria escolhida uma vez vem preenchida na próxima e vira regra', async ({ app }) => {
  await app.lancar({ descricao: 'MERCADO LIVRE - GAITA', valor: '38,25', data: '2026-12-05', carteira: CARTAO, categoria: 'Lazer' });
  await app.abrirFormulario();
  await app.preencherDescricao('mercado livre - gaita');
  await expect(app.form.locator('[name=categoria]')).toHaveValue('Lazer');
  await expect(app.page.locator('#dicaCategoria')).toHaveText('Sugerida pelo histórico');
  expect(app.tabela('REGRAS')).toEqual([expect.objectContaining({ padrao: 'MERCADO LIVRE - GAITA', categoria: 'Lazer' })]);
});

test('08 categoria Empréstimo mostra o campo Pessoa e grava o nome', async ({ app }) => {
  await app.abrirFormulario();
  const pessoa = app.form.locator('[name=pessoa]');
  await app.form.locator('[name=categoria]').selectOption('Lazer');
  await expect(pessoa).toBeHidden();
  await app.form.locator('[name=categoria]').selectOption('Empréstimo');
  await expect(pessoa).toBeVisible();
  await app.form.getByRole('button', { name: 'Cancelar' }).click();

  await app.lancar({ descricao: 'Compra para amigo', valor: '80,00', data: '2026-12-02', carteira: CARTAO, categoria: 'Empréstimo', pessoa: 'Ana' });
  await expect(app.lista).toContainText('Ana');
  expect(app.tabela('LANCAMENTOS')[0].pessoa).toBe('Ana');
});

test('09 lançar os recorrentes do mês duas vezes cria só um', async ({ app }) => {
  const { page } = app;
  await page.getByRole('button', { name: 'Gerenciar' }).click();
  await page.getByRole('button', { name: 'Novo recorrente' }).click();
  const form = page.locator('#formRec');
  await form.locator('[name=descricao]').fill('Academia');
  await form.locator('[name=valor]').fill('90,00');
  await form.locator('[name=carteira_id]').selectOption({ label: 'Conta' });
  await form.locator('[name=categoria]').selectOption('Saúde e autocuidado');
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.locator('#listaRec')).toContainText('Academia');

  const lancar = page.getByRole('button', { name: 'Lançar os deste mês' });
  await lancar.click();
  await expect(page.locator('#toast')).toHaveText('1 lançamento(s) criado(s).');
  await lancar.click();
  await expect(page.locator('#toast')).toContainText('Nada a lançar');
  expect(app.tabela('LANCAMENTOS')).toHaveLength(1);
});

test('10 a fatura do cartão mostra fechamento, vencimento e total', async ({ app }) => {
  await app.lancar({ descricao: 'Tênis', valor: '200,00', data: '2026-12-05', carteira: CARTAO, categoria: 'Lazer' });
  await app.irParaMes('jan');
  const fatura = app.fixos.getByRole('button', { name: CARTAO });
  await expect(fatura).toContainText('vence 09/01');
  await expect(fatura).toContainText(reais('200,00'));
  await fatura.click();
  await expect(app.page.locator('#tela-credito')).toContainText('Fatura de jan/27 · fecha dia 2, vence 09/01');
  await expect(app.page.locator('#tela-credito')).toContainText('Tênis');
});
