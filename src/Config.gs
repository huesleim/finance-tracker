/**
 * Config.gs — fonte única da verdade sobre o banco.
 * Cada tabela = uma aba. A ordem das colunas aqui é a ordem na planilha.
 * Tipos: text | num | int | bool | date (yyyy-MM-dd) | month (yyyy-MM)
 */

const TZ = 'America/Fortaleza';

const TABELAS = {
  CARTEIRAS: {
    id: 'id:text', nome: 'nome:text', tipo: 'tipo:text',
    dia_fechamento: 'dia_fechamento:int', dia_vencimento: 'dia_vencimento:int', ativa: 'ativa:bool'
  },
  CATEGORIAS: { nome: 'nome:text', tipo: 'tipo:text', cor: 'cor:text' },
  LANCAMENTOS: {
    id: 'id:text', data: 'data:date', descricao: 'descricao:text', valor: 'valor:num',
    tipo: 'tipo:text', categoria: 'categoria:text', carteira_id: 'carteira_id:text',
    carteira_destino_id: 'carteira_destino_id:text', compra_id: 'compra_id:text',
    parcela_n: 'parcela_n:int', recorrente_id: 'recorrente_id:text', mes_fatura: 'mes_fatura:month',
    pessoa: 'pessoa:text', origem: 'origem:text'
  },
  COMPRAS_PARCELADAS: {
    id: 'id:text', data_compra: 'data_compra:date', descricao: 'descricao:text',
    valor_total: 'valor_total:num', n_parcelas: 'n_parcelas:int', valor_parcela: 'valor_parcela:num',
    carteira_id: 'carteira_id:text', categoria: 'categoria:text'
  },
  RECORRENTES: {
    id: 'id:text', descricao: 'descricao:text', valor: 'valor:num', tipo: 'tipo:text',
    categoria: 'categoria:text', carteira_id: 'carteira_id:text', dia: 'dia:int',
    inicio: 'inicio:month', fim: 'fim:month', ativo: 'ativo:bool'
  },
  REGRAS: {
    padrao: 'padrao:text', modo: 'modo:text', categoria: 'categoria:text',
    origem: 'origem:text', usos: 'usos:int', atualizado_em: 'atualizado_em:date'
  },
  ORCAMENTOS: { mes: 'mes:month', categoria: 'categoria:text', limite: 'limite:num' },
  INVESTIMENTOS: {
    id: 'id:text', instituicao: 'instituicao:text', nome: 'nome:text',
    tipo_rendimento: 'tipo_rendimento:text', taxa: 'taxa:num', data_inicio: 'data_inicio:date', vencimento: 'vencimento:date'
  },
  APORTES: { investimento_id: 'investimento_id:text', data: 'data:date', valor: 'valor:num' },
  DESEJOS: { item: 'item:text', preco: 'preco:num', link: 'link:text', comprado: 'comprado:bool' }
};

/** Lista de colunas de uma tabela: [{nome, tipo}] na ordem da planilha. */
function colunas(tabela) {
  const def = TABELAS[tabela];
  if (!def) throw new Error('Tabela desconhecida: ' + tabela);
  return Object.keys(def).map(function (k) {
    const partes = def[k].split(':');
    return { nome: partes[0], tipo: partes[1] };
  });
}

const TIPOS_LANCAMENTO = ['despesa', 'receita', 'transferencia'];
const TIPOS_CARTEIRA = ['conta', 'cartao', 'dinheiro'];

const SEED_CATEGORIAS = [
  ['Essenciais', 'despesa', '#9B72CF'], ['Educação', 'despesa', '#A9D8F5'], ['Saúde e autocuidado', 'despesa', '#7C9CF0'],
  ['Lazer', 'despesa', '#FFE5A0'], ['Roupas e afins', 'despesa', '#FFB48A'], ['Utilitários', 'despesa', '#E6CFF2'],
  ['Presentes', 'despesa', '#F5A3A0'], ['Empréstimo', 'despesa', '#B0703A'],
  ['Mobilidade', 'despesa', '#9FBEC9'], ['Alimentação', 'despesa', '#F2785C'],
  ['Salário', 'receita', '#C9B79C'], ['Reembolso', 'receita', '#C7A3D9'], ['Outros', 'receita', '#8B9491']
];

// Usados na projeção quando a consulta ao Banco Central falha (a tela deixa editar). Em % ao ano.
const INDICES_PADRAO = { selic: 13.75, ipca: 5.32, referencia: '2026-12-09' };
