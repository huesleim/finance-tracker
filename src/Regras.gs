/**
 * Regras.gs — autocategorização (a "memória" do app).
 * Uma regra liga um padrão de texto a uma categoria.
 *   modo 'igual'  : a descrição normalizada inteira é igual ao padrão
 *   modo 'contem' : a descrição contém o padrão (vence o padrão mais longo)
 * 'igual' sempre vence 'contem'. Ao salvar, a descrição vira/atualiza uma regra 'igual'.
 */

/** @return {{categoria: string, regra: Object}|null} */
function sugerirCategoria(descricao, regras) {
  const alvo = normalizarTexto(descricao);
  if (!alvo) return null;

  const igual = regras.filter(function (r) {
    return r.modo === 'igual' && normalizarTexto(r.padrao) === alvo;
  })[0];
  if (igual) return { categoria: igual.categoria, regra: igual };

  const contem = regras
    .filter(function (r) {
      const p = normalizarTexto(r.padrao);
      return r.modo === 'contem' && p && alvo.indexOf(p) >= 0;
    })
    .sort(function (a, b) { return normalizarTexto(b.padrao).length - normalizarTexto(a.padrao).length; })[0];
  return contem ? { categoria: contem.categoria, regra: contem } : null;
}

/**
 * Decide o que gravar depois de um lançamento salvo. Não toca na planilha.
 * @return {{acao: 'criar'|'atualizar'|'nada', regra?: Object}}
 */
function aprenderRegra(descricao, categoria, regras, hoje) {
  const padrao = normalizarTexto(descricao);
  if (!padrao || !categoria) return { acao: 'nada' };

  const existente = regras.filter(function (r) {
    return r.modo === 'igual' && normalizarTexto(r.padrao) === padrao;
  })[0];

  if (!existente) {
    return {
      acao: 'criar',
      regra: { padrao: padrao, modo: 'igual', categoria: categoria, origem: 'aprendida', usos: 1, atualizado_em: hoje }
    };
  }
  return {
    acao: 'atualizar',
    regra: {
      padrao: existente.padrao,
      modo: 'igual',
      categoria: categoria,
      origem: existente.categoria === categoria ? existente.origem : 'aprendida',
      usos: (Number(existente.usos) || 0) + 1,
      atualizado_em: hoje
    }
  };
}

/** Aplica aprenderRegra na aba REGRAS. */
function registrarAprendizado(descricao, categoria) {
  const regras = Repo.listar('REGRAS');
  const r = aprenderRegra(descricao, categoria, regras, hojeISO());
  if (r.acao === 'criar') Repo.inserir('REGRAS', [r.regra]);
  if (r.acao === 'atualizar') {
    Repo.atualizarOnde('REGRAS', function (x) {
      return x.modo === 'igual' && normalizarTexto(x.padrao) === normalizarTexto(r.regra.padrao);
    }, r.regra);
  }
}
