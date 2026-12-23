/**
 * Investimentos.gs — cadastro e projeção de rendimento.
 * A projeção é uma estimativa: supõe que os índices (Selic, IPCA) ficam parados no valor informado.
 */

const TIPOS_RENDIMENTO = ['selic', 'cdi', 'prefixado', 'ipca', 'poupanca'];

// Parte do rendimento que o IOF leva em resgates antes de 30 dias (posição = dias - 1).
const IOF_DIAS = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3];

/** IR da renda fixa: cai com o tempo de aplicação. Incide só sobre o rendimento. */
function aliquotaIR(dias) {
  if (dias <= 180) return 0.225;
  if (dias <= 360) return 0.2;
  if (dias <= 720) return 0.175;
  return 0.15;
}

function aliquotaIOF(dias) {
  return dias >= 30 ? 0 : (IOF_DIAS[Math.max(dias, 1) - 1] || 0) / 100;
}

function diasEntre(de, ate) {
  return Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(de + 'T00:00:00Z')) / 86400000);
}

/** Taxa anual efetiva (0.1378 = 13,78%). indices em % ao ano. */
function taxaAnual(inv, indices) {
  const taxa = (Number(inv.taxa) || 0) / 100;
  const selic = (Number(indices.selic) - 0.1) / 100; // Selic efetiva e CDI ficam ~0,10 ponto abaixo da meta
  switch (inv.tipo_rendimento) {
    case 'selic': return (1 + selic) * (1 + taxa) - 1;
    case 'cdi': return selic * taxa;
    case 'prefixado': return taxa;
    case 'ipca': return (1 + Number(indices.ipca) / 100) * (1 + taxa) - 1;
    case 'poupanca': return Math.pow(1.005, 12) - 1; // 0,5% ao mês, sem a TR
    default: throw new Error('Tipo de rendimento inválido: ' + inv.tipo_rendimento);
  }
}

/**
 * Um ponto por mês, de hoje até maxMeses (ou até o vencimento). Pura.
 * @return {Object[]} [{meses, data, aplicado, bruto, custodia, iof, ir, liquido}]
 */
function projetarInvestimento(inv, aportes, hoje, indices, maxMeses) {
  const anual = taxaAnual(inv, indices);
  const isento = inv.tipo_rendimento === 'poupanca';
  const aplicado = arred2(aportes.reduce(function (s, a) { return s + a.valor; }, 0));
  const brutoEm = function (data) {
    return aportes.map(function (a) {
      const dias = Math.max(diasEntre(a.data, data), 0);
      return { dias: dias, ganho: a.valor * (Math.pow(1 + anual, dias / 365) - 1) };
    });
  };

  const pontos = [];
  let custodia = 0;
  for (let m = 0; m <= maxMeses; m++) {
    const data = addMeses(hoje, m);
    if (inv.vencimento && data > inv.vencimento && m > 0) break;
    const partes = brutoEm(data);
    const bruto = aplicado + partes.reduce(function (s, p) { return s + p.ganho; }, 0);
    // Tesouro Selic: a B3 cobra 0,20% ao ano sobre o que passar de R$ 10 mil.
    if (inv.tipo_rendimento === 'selic' && m > 0) custodia += Math.max(bruto - 10000, 0) * 0.002 / 12;
    let iof = 0;
    let ir = 0;
    if (!isento) {
      partes.forEach(function (p) {
        const i = p.ganho * aliquotaIOF(p.dias);
        iof += i;
        ir += (p.ganho - i) * aliquotaIR(p.dias);
      });
    }
    pontos.push({
      meses: m, data: data, aplicado: aplicado, bruto: arred2(bruto), custodia: arred2(custodia),
      iof: arred2(iof), ir: arred2(ir), liquido: arred2(bruto - custodia - iof - ir)
    });
  }
  return pontos;
}

function listarInvestimentos() {
  const aportes = Repo.listar('APORTES');
  return Repo.listar('INVESTIMENTOS').map(function (i) {
    i.aportes = aportes.filter(function (a) { return a.investimento_id === i.id; })
      .map(function (a) { return { data: a.data, valor: a.valor }; });
    i.aplicado = arred2(i.aportes.reduce(function (s, a) { return s + a.valor; }, 0));
    return i;
  });
}

function projetarInvestimentoPorId(id, indices) {
  const inv = porId(listarInvestimentos())[id];
  if (!inv) throw new Error('Aplicação não encontrada.');
  const ind = {};
  ['selic', 'ipca'].forEach(function (k) {
    ind[k] = parseValor(indices[k]);
    if (!(ind[k] >= 0 && ind[k] <= 100)) throw new Error('Índice inválido: ' + indices[k]);
  });
  return projetarInvestimento(inv, inv.aportes, hojeISO(), ind, 120);
}

/** Confere tudo antes de gravar. Pura. d.aportes = [{data, valor}] */
function validarInvestimento(d) {
  const instituicao = String(d.instituicao || '').trim();
  const nome = String(d.nome || '').trim();
  if (!instituicao || !nome) throw new Error('Preencha a instituição e o nome da aplicação.');
  if (TIPOS_RENDIMENTO.indexOf(d.tipo_rendimento) < 0) throw new Error('Escolha o tipo de rendimento.');
  if (d.vencimento && !/^\d{4}-\d{2}-\d{2}$/.test(d.vencimento)) throw new Error('Vencimento inválido.');
  const aportes = (d.aportes || []).map(function (a) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.data || ''))) throw new Error('Data de aporte inválida.');
    const valor = arred2(parseValor(a.valor));
    if (!(valor > 0)) throw new Error('O valor do aporte precisa ser maior que zero.');
    return { data: a.data, valor: valor };
  }).sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  if (!aportes.length) throw new Error('Informe pelo menos um aporte.');
  return {
    inv: {
      instituicao: instituicao, nome: nome, tipo_rendimento: d.tipo_rendimento,
      taxa: d.tipo_rendimento === 'poupanca' ? '' : parseValor(d.taxa),
      data_inicio: aportes[0].data, vencimento: d.vencimento || ''
    },
    aportes: aportes
  };
}

/** Cria, ou atualiza quando vem com id (os aportes são trocados pela lista recebida). */
function salvarInvestimento(d) {
  const v = validarInvestimento(d);
  return Repo.comLock(function () {
    const id = d.id || novoId();
    if (d.id) {
      if (!Repo.atualizar('INVESTIMENTOS', id, v.inv)) throw new Error('Aplicação não encontrada.');
      Repo.excluirOnde('APORTES', function (a) { return a.investimento_id === id; });
    } else {
      Repo.inserir('INVESTIMENTOS', [Object.assign({ id: id }, v.inv)]);
    }
    Repo.inserir('APORTES', v.aportes.map(function (a) { return Object.assign({ investimento_id: id }, a); }));
    return id;
  });
}

function excluirInvestimento(id) {
  return Repo.comLock(function () {
    Repo.excluirOnde('APORTES', function (a) { return a.investimento_id === id; });
    return Repo.excluirOnde('INVESTIMENTOS', function (i) { return i.id === id; });
  });
}
