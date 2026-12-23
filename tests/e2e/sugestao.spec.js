// Sugestão de categoria quando a resposta do servidor demora.
const { test, expect } = require('./app');

const categoria = (app) => app.form.locator('[name=categoria]');

test.beforeEach(async ({ app }) => {
  // Cria a regra Uber → Mobilidade.
  await app.lancar({ descricao: 'Uber', valor: '20,00', data: '2026-12-09', carteira: 'Conta', categoria: 'Mobilidade' });
});

test('categoria escolhida à mão não é trocada pela sugestão atrasada', async ({ app }) => {
  const soltar = app.segurar('api_sugerirCategoria');
  await app.abrirFormulario();
  await app.preencherDescricao('Uber');
  await categoria(app).selectOption('Lazer');
  await soltar();
  await expect(categoria(app)).toHaveValue('Lazer');
  await expect(app.page.locator('#dicaCategoria')).toHaveText('');
});

test('sugestão atrasada de uma descrição que já mudou é ignorada', async ({ app }) => {
  const soltar = app.segurar('api_sugerirCategoria');
  await app.abrirFormulario();
  await app.preencherDescricao('Uber');
  await app.form.locator('[name=descricao]').fill('Padaria');
  await soltar();
  await expect(categoria(app)).toHaveValue('');
});

test('sugestão atrasada não entra num formulário fechado e aberto de novo', async ({ app }) => {
  const soltar = app.segurar('api_sugerirCategoria');
  await app.abrirFormulario();
  await app.preencherDescricao('Uber');
  await app.form.getByRole('button', { name: 'Cancelar' }).click();
  await app.abrirFormulario();
  await soltar();
  await expect(categoria(app)).toHaveValue('');
});

test('sugestão atrasada ainda vale se nada mudou', async ({ app }) => {
  const soltar = app.segurar('api_sugerirCategoria');
  await app.abrirFormulario();
  await app.preencherDescricao('Uber');
  await soltar();
  await expect(categoria(app)).toHaveValue('Mobilidade');
});
