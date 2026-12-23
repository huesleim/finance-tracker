/**
 * Api.gs — a portaria. As únicas funções que a tela chama (google.script.run.api_*).
 * Recebem e devolvem objetos simples (sem Date), para atravessar a ponte sem perda.
 */

function api_bootstrap() {
  return {
    hoje: hojeISO(),
    carteiras: Repo.listar('CARTEIRAS', function (c) { return c.ativa; }),
    categorias: Repo.listar('CATEGORIAS'),
    indices: INDICES_PADRAO,
    tema: PropertiesService.getScriptProperties().getProperty('TEMA') || ''
  };
}

function api_listarMes(mes, carteiraId) {
  return listarMes(mes, carteiraId || '');
}

function api_salvarLancamento(dados) {
  const n = Number(dados.n_parcelas) || 1;
  if (dados.tipo === 'despesa' && n > 1) {
    return criarCompraParcelada({
      data_compra: dados.data, descricao: dados.descricao, valor_total: dados.valor,
      n_parcelas: n, carteira_id: dados.carteira_id, categoria: dados.categoria, pessoa: dados.pessoa
    }).compra;
  }
  return criarLancamento(dados);
}

function api_editarLancamento(id, dados) { return editarLancamento(id, dados); }

function api_sugestoes() { return montarSugestoes(Repo.listar('LANCAMENTOS'), hojeISO(), Repo.listar('RECORRENTES')); }

function api_excluirLancamento(id) {
  return excluirLancamento(id);
}

function api_sugerirCategoria(descricao) {
  const s = sugerirCategoria(descricao, Repo.listar('REGRAS'));
  return s ? s.categoria : '';
}

function api_listarRecorrentes() {
  return Repo.listar('RECORRENTES');
}

function api_salvarRecorrente(d) {
  return Repo.comLock(function () {
    const carteiras = porId(Repo.listar('CARTEIRAS'));
    // Valida como um lançamento comum (descrição, valor, tipo, categoria, carteira).
    const base = validarLancamento({
      tipo: d.tipo, descricao: d.descricao, valor: d.valor, data: hojeISO(),
      categoria: d.categoria, carteira_id: d.carteira_id
    }, carteiras, Repo.listar('CATEGORIAS'));
    if (base.tipo === 'transferencia') throw new Error('Recorrente de transferência não é suportado.');

    const dia = parseInt(d.dia, 10);
    if (!(dia >= 1 && dia <= 31)) throw new Error('Dia inválido: ' + d.dia);
    if (d.inicio && !/^\d{4}-\d{2}$/.test(d.inicio)) throw new Error('Início inválido.');
    if (d.fim && !/^\d{4}-\d{2}$/.test(d.fim)) throw new Error('Fim inválido.');
    if (d.inicio && d.fim && d.fim < d.inicio) throw new Error('O fim é antes do início.');

    if (d.id) {
      return Repo.atualizar('RECORRENTES', d.id, {
        descricao: base.descricao, valor: base.valor, categoria: base.categoria, carteira_id: base.carteira_id,
        dia: dia, inicio: d.inicio || mesDe(hojeISO()), fim: d.fim || ''
      });
    }
    const rec = {
      id: novoId(), descricao: base.descricao, valor: base.valor, tipo: base.tipo,
      categoria: base.categoria, carteira_id: base.carteira_id, dia: dia,
      inicio: d.inicio || mesDe(hojeISO()), fim: d.fim || '', ativo: true
    };
    Repo.inserir('RECORRENTES', [rec]);
    return rec;
  });
}

function api_alternarRecorrente(id, ativo) {
  return Repo.comLock(function () {
    return Repo.atualizar('RECORRENTES', id, { ativo: !!ativo });
  });
}

/** Botão "lançar recorrentes agora" (útil para testar sem esperar o gatilho). */
function api_gerarRecorrentesAgora() {
  return gerarRecorrentesDoMes();
}

/** Home: lançamentos do mês + recorrentes que ainda não foram lançados (só do mês atual em diante). */
function api_home(mes) {
  const r = listarMes(mes, '');
  r.previstos = mes < mesDe(hojeISO()) ? [] : lancamentosRecorrentesDoMes(
    mes, Repo.listar('RECORRENTES'), Repo.listar('LANCAMENTOS'), porId(Repo.listar('CARTEIRAS')));
  return r;
}

function api_credito(mes, carteiraId) { return detalharCredito(mes, carteiraId || ''); }

function api_resumoCarteiras(mes) { return resumoCarteiras(mes); }
function api_salvarCarteira(d) { return salvarCarteira(d); }
function api_salvarInvestimento(d) { return salvarInvestimento(d); }
function api_excluirInvestimento(id) { return excluirInvestimento(id); }
function api_projetarInvestimento(id, indices) { return projetarInvestimentoPorId(id, indices); }

function api_planejados() { return resumoPlanejados(); }
function api_salvarDesejo(d) { return salvarDesejo(d); }
function api_marcarDesejo(item, comprado) { return marcarDesejo(item, comprado); }
function api_comprarDesejos(d) { return comprarDesejos(d); }
function api_excluirDesejo(item) { return excluirDesejo(item); }

/** Tema de cores, guardado no script para valer no celular e no PC. */
function api_salvarTema(tema) {
  if (!/^[a-z]{1,20}$/.test(String(tema))) throw new Error('Tema inválido.');
  PropertiesService.getScriptProperties().setProperty('TEMA', tema);
}
