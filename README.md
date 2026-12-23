# Finance Tracker

App pessoal de controle financeiro, feito para usar no celular e no PC. Roda em Google Apps Script (Web App), com o Google Sheets como banco e JavaScript puro na tela.

## O que faz

- Lança despesas, receitas e transferências, por carteira e categoria.
- Divide compras parceladas e põe cada parcela na fatura certa do cartão.
- Lança sozinho os gastos fixos no dia 1 de cada mês.
- Sugere a categoria e aprende com as correções.
- Projeta as próximas faturas, as compras planejadas e o rendimento de investimentos.

## Privacidade

- Este repositório tem só o código. Os lançamentos ficam na planilha, na conta Google de quem instala.
- O ID da planilha é gravado pelo `setup()` nas propriedades do script, fora do código.
- O ID do script fica no `.clasp.json`, que está no `.gitignore`. O repositório traz só o `.clasp.json.example`.
- O Web App roda com acesso **só para o dono** (`access: MYSELF`, em `src/appsscript.json`).

## Estrutura

```
src/                 tudo que vai para o Apps Script (clasp push)
  Config.gs          esquema das tabelas (fonte única da verdade)
  Util.gs            datas ISO, valores, normalização de texto
  Repo.gs            único arquivo que lê/grava a planilha
  Fatura.gs          mês da fatura
  Parcelas.gs        compra parcelada -> N lançamentos
  Recorrentes.gs     lançamentos fixos + gatilho mensal
  Regras.gs          autocategorização (sugerir e aprender)
  Lancamentos.gs     validar, criar, listar, excluir
  Credito.gs         projeção das faturas e parcelas em aberto
  Carteiras.gs       carteiras e resumo do mês
  Investimentos.gs   aplicações, aportes e projeção de rendimento
  Edicao.gs          editar lançamento, compra parcelada e autofill
  Planejados.gs      compras futuras (aba DESEJOS) e impacto no orçamento
  Api.gs             funções chamadas pela tela (api_*)
  Code.gs            doGet / include
  Setup.gs           setup() e instalarGatilhos()
  Testes.gs          rodarTestes() das funções puras
  Index.html, Styles.html, App.html   a tela
tools/run_tests.js         roda rodarTestes() no Node
tools/integration_test.js  fluxo completo pela Api, com a planilha falsa
tools/planilha_falsa.js    planilha do Google em memória, usada nos testes
tests/e2e/                 testes de tela com Playwright
```

## Primeira vez

1. Crie uma planilha vazia no Google Sheets → Extensões → Apps Script. Dê o nome "Finance Tracker".
2. No editor: Configurações do projeto (engrenagem) → copie o **ID do script**.
3. Ative a API do Apps Script em https://script.google.com/home/usersettings.
4. No terminal:
   ```
   npm install -g @google/clasp
   clasp login
   ```
5. Na pasta do projeto, copie `.clasp.json.example` para `.clasp.json` e cole o ID do script.
6. `clasp push` (responda "y" se perguntar sobre sobrescrever o manifesto).
7. No editor do Apps Script, rode na ordem (menu de funções no topo):
   - `setup` (autorize o acesso na primeira vez)
   - `rodarTestes` → o log deve mostrar `60 ok, 0 falha(s)`
   - `instalarGatilhos`
8. Implantar → Nova implantação → tipo **App da Web** → Executar como: **eu** → Quem pode acessar: **só eu** → Implantar. Copie a URL.
9. Abra a URL no celular e adicione à tela inicial.

## Dia a dia

- Editou o código: `clasp push`. Para ver na URL de produção: Implantar → Gerenciar implantações → editar → Nova versão.
  Para testar sem nova versão, use a URL de teste (Implantar → Testar implantações), que sempre roda o código mais recente.
- Não renomeie nem reordene colunas da planilha à mão: o cabeçalho é o contrato com o código (o app avisa se mudar).
- Temas: as cores ficam no começo de `Styles.html`, um bloco `[data-tema=...]` por tema; os nomes do menu ficam em `TEMAS`, no `App.html`.

## Testes

Precisa do Node 22. Na primeira vez: `npm install` e `npx playwright install chromium`.

| Comando | O que testa |
| --- | --- |
| `npm run test:unit` | Regras puras: fatura, parcelas, recorrentes, categorias |
| `npm run test:integration` | A Api inteira, com uma planilha em memória |
| `npm run test:e2e` | A tela em tamanho de celular, com Playwright |
| `npm test` | Tudo |

Os testes usam dados fictícios e não acessam a internet nem a planilha real. O relatório da tela abre com `npx playwright show-report`. No GitHub, tudo roda a cada push (`.github/workflows/tests.yml`).
