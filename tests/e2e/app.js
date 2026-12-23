// Abre a tela real (Index.html) no navegador, ligada aos .gs reais com a planilha em memória.
// Cada teste recebe um app novo e vazio. Nada sai para a internet.
const fs = require('fs');
const path = require('path');
const { test: base, expect } = require('@playwright/test');
const { criarApp } = require('../../tools/planilha_falsa');

const HOJE = '2026-12-10';
const URL_APP = 'http://finance-tracker.test/';
const SRC = path.join(__dirname, '..', '..', 'src');
const ler = (nome) => fs.readFileSync(path.join(SRC, nome + '.html'), 'utf8');

// Faz o papel do google.script.run: mesma forma de chamar, mas quem responde é o Node.
const PONTE = `<script>
  window.google = { script: { get run() {
    let ok = () => {}, erro = () => {};
    const p = new Proxy({}, { get: (_, nome) => {
      if (nome === 'withSuccessHandler') return (f) => { ok = f; return p; };
      if (nome === 'withFailureHandler') return (f) => { erro = f; return p; };
      return (...args) => { window.__api(nome, args).then((r) => r.erro ? erro(new Error(r.erro)) : ok(r.valor)); };
    } });
    return p;
  } } };
</script>`;

const montarPagina = () => ler('Index')
  .replace(/<\?!=\s*include\('(\w+)'\)\s*\?>/g, (_, nome) => ler(nome))
  .replace('<head>', () => '<head>' + PONTE);

class App {
  constructor(page, servidor, esperas) {
    this.page = page;
    this.servidor = servidor;
    this.esperas = esperas;
    this.lista = page.locator('#lista');
    this.fixos = page.locator('#painelFixos');
    this.saidas = page.locator('#totDespesas');
    this.form = page.locator('#formLanc');
  }

  /** Linhas gravadas numa aba da planilha. */
  tabela(nome) { return this.servidor.run(`JSON.parse(JSON.stringify(Repo.listar('${nome}')))`); }

  /** Segura as respostas de uma api_*, como numa internet lenta. Devolve a função que solta e espera chegar na tela. */
  segurar(nome) {
    let soltar;
    this.esperas[nome] = new Promise((r) => { soltar = r; });
    return async () => {
      delete this.esperas[nome];
      soltar();
      await this.page.evaluate(() => new Promise((r) => setTimeout(r, 200)));
    };
  }

  async irParaMes(nome) {
    const titulo = this.page.locator('#mesTitulo');
    for (let i = 0; i < 12 && !(await titulo.textContent()).startsWith(nome); i++) {
      await this.page.getByLabel('Mês seguinte').click();
    }
    await expect(titulo).toContainText(nome);
    await expect(this.page.locator('body')).not.toHaveClass(/carregando/);
  }

  async abrirFormulario(tipo) {
    await this.page.getByLabel('Novo lançamento').click();
    if (tipo) await this.form.getByRole('button', { name: tipo, exact: true }).click();
  }

  async preencherDescricao(texto) {
    await this.form.locator('[name=descricao]').fill(texto);
    await this.form.locator('[name=valor]').focus(); // sair do campo dispara a sugestão de categoria
  }

  async lancar({ tipo = 'Despesa', descricao, valor, data, carteira, categoria, parcelas, destino, pessoa }) {
    await this.abrirFormulario(tipo);
    await this.preencherDescricao(descricao);
    await this.form.locator('[name=valor]').fill(valor);
    await this.form.locator('[name=data]').fill(data);
    await this.form.locator('[name=carteira_id]').selectOption({ label: carteira });
    if (destino) await this.form.locator('[name=carteira_destino_id]').selectOption({ label: destino });
    if (categoria) await this.form.locator('[name=categoria]').selectOption({ label: categoria });
    if (parcelas) await this.form.locator('[name=n_parcelas]').fill(String(parcelas));
    if (pessoa) await this.form.locator('[name=pessoa]').fill(pessoa);
    await this.form.getByRole('button', { name: 'Salvar' }).click();
    await expect(this.form).toBeHidden();
  }
}

const test = base.extend({
  app: async ({ page }, use) => {
    const servidor = criarApp(HOJE);
    servidor.run('setup()');
    await page.route('**/*', (rota) => rota.request().url() === URL_APP
      ? rota.fulfill({ contentType: 'text/html; charset=utf-8', body: montarPagina() })
      : rota.abort());
    const esperas = {};
    await page.exposeFunction('__api', async (nome, args) => {
      await esperas[nome];
      try {
        if (!/^api_\w+$/.test(nome)) throw new Error('A tela só pode chamar api_*: ' + nome);
        servidor.ctx.__args = args;
        const valor = servidor.run(`${nome}(...__args)`);
        return { valor: valor === undefined ? null : JSON.parse(JSON.stringify(valor)) };
      } catch (e) { return { erro: e.message }; }
    });
    const errosDeTela = [];
    page.on('pageerror', (e) => errosDeTela.push(e.message));
    await page.goto(URL_APP);
    await expect(page.locator('#mesTitulo')).toContainText('dez');
    await use(new App(page, servidor, esperas));
    expect(errosDeTela, 'erros de JavaScript na tela').toEqual([]);
  }
});

module.exports = { test, expect };
