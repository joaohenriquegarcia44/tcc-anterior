/**
 * Análise de demanda do vendedor.
 *
 * Trabalha só sobre os pedidos já carregados (nada de Firestore aqui): recebe a
 * lista normalizada e devolve médias por dia da semana, ranking por dia,
 * concentração por produto, horário de pico e os "tickets" de conclusão.
 * Manter as contas puras deixa o hook enxuto e o resultado testável.
 */

export type ItemAnalise = {
  nome: string;
  imagem?: string;
  quantidade: number;
};

/** Pedido já normalizado pela camada de dados. */
export type PedidoAnalise = {
  data: Date;
  /** Dia local em "AAAA-MM-JJ" — comparável como string. */
  chave: string;
  total: number;
  itens: Record<string, ItemAnalise>;
};

export type DiaSemanaInfo = {
  /** Índice do `Date.getDay()`: 0 = domingo, 1 = segunda... */
  dia: number;
  nome: string;
  curto: string;
  /** Como aparece no meio da frase: "na sexta", "entre terça e quinta". */
  referencia: string;
};

/** Semana de segunda a domingo, na ordem em que o vendedor lê o calendário. */
export const SEMANA: DiaSemanaInfo[] = [
  { dia: 1, nome: 'Segunda-feira', curto: 'Seg', referencia: 'segunda' },
  { dia: 2, nome: 'Terça-feira', curto: 'Ter', referencia: 'terça' },
  { dia: 3, nome: 'Quarta-feira', curto: 'Qua', referencia: 'quarta' },
  { dia: 4, nome: 'Quinta-feira', curto: 'Qui', referencia: 'quinta' },
  { dia: 5, nome: 'Sexta-feira', curto: 'Sex', referencia: 'sexta' },
  { dia: 6, nome: 'Sábado', curto: 'Sáb', referencia: 'sábado' },
  { dia: 0, nome: 'Domingo', curto: 'Dom', referencia: 'domingo' },
];

export type ProdutoDoDia = {
  id: string;
  nome: string;
  quantidade: number;
  /** 0..1: fatia do item dentro dos itens vendidos naquele dia. */
  participacao: number;
};

export type ResumoDiaSemana = DiaSemanaInfo & {
  /** Se o vendedor mantém este dia no cálculo (filtro de dias considerados). */
  incluido: boolean;
  itens: number;
  pedidos: number;
  /** Quantos dias desse dia da semana existem na janela analisada. */
  ocorrencias: number;
  mediaItens: number;
  mediaPedidos: number;
  /** 0..1 em relação ao dia mais forte; usado para a intensidade da faixa. */
  intensidade: number;
  produtos: ProdutoDoDia[];
};

export type ConcentracaoProduto = {
  id: string;
  nome: string;
  quantidade: number;
  principalDia: number;
  principalDiaNome: string;
  participacaoPrincipal: number;
  segundoDia: number;
  segundoDiaNome: string;
  participacaoTopDois: number;
};

export type HorarioPico = {
  hora: number;
  pedidos: number;
  itens: number;
  mediaPedidos: number;
  mediaItens: number;
};

export type Ticket = {
  id: string;
  emoji: string;
  titulo: string;
  texto: string;
  sugestao?: string;
  tom: 'positivo' | 'atencao' | 'neutro';
};

export type ResultadoAnalise = {
  historicoInicio: Date;
  historicoFim: Date;
  historicoDias: number;
  semanasComDados: number;
  poucosDados: boolean;
  totalItens: number;
  totalPedidos: number;
  dias: ResumoDiaSemana[];
  concentracao: ConcentracaoProduto[];
  horarioPico: HorarioPico | null;
  tickets: Ticket[];
};

export type OpcoesAnalise = {
  /** Tamanho da janela de histórico usada nas análises. Padrão: 84 dias. */
  historicoDias?: number;
  /** Data de referência (para testes). Padrão: agora. */
  agora?: Date;
  /** Abaixo disso o produto não entra no ticket de concentração. */
  minimoConcentracao?: number;
  /** Dias da semana considerados (0=domingo..6=sábado). Padrão: todos. */
  diasIncluidos?: number[];
};

/** Aceita Timestamp do Firestore, Date ou string. */
export function paraData(valor: any): Date | null {
  if (!valor) return null;
  if (typeof valor.toDate === 'function') return valor.toDate();
  if (valor instanceof Date) return valor;
  const d = new Date(valor);
  return isNaN(d.getTime()) ? null : d;
}

/** Dia local em "AAAA-MM-JJ" — comparável como string e estável por fuso. */
export function chaveDia(d: Date): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
}

/** Chave da semana (segunda-feira) a que o dia pertence. */
function chaveSemana(d: Date): string {
  const copia = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const deslocamento = (copia.getDay() + 6) % 7;
  copia.setDate(copia.getDate() - deslocamento);
  return chaveDia(copia);
}

function diasDoIntervalo(inicio: Date, fim: Date): Date[] {
  const dias: Date[] = [];
  const cursor = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
  const limite = new Date(fim.getFullYear(), fim.getMonth(), fim.getDate());
  while (cursor.getTime() <= limite.getTime()) {
    dias.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dias;
}

function numero(valor: number, casas = 1): string {
  return (Number(valor) || 0).toLocaleString('pt-BR', {
    maximumFractionDigits: casas,
  });
}

function textoDoisDias(produto: ConcentracaoProduto): string {
  if (produto.segundoDia < 0 || produto.segundoDiaNome === produto.principalDiaNome) {
    return `na ${produto.principalDiaNome}`;
  }
  return `na ${produto.principalDiaNome} e na ${produto.segundoDiaNome}`;
}

/**
 * Monta todas as análises de uma vez. A janela é sempre fechada em semanas
 * completas de calendário, então dias sem venda contam como zero na média —
 * é o que evita dizer que a sexta vende mais só porque houve mais sextas.
 */
export function analisarDemanda(
  pedidos: PedidoAnalise[],
  opcoes: OpcoesAnalise = {}
): ResultadoAnalise {
  const historicoDias = Math.max(1, Math.floor(opcoes.historicoDias ?? 84));
  const minimoConcentracao = Math.max(1, Math.floor(opcoes.minimoConcentracao ?? 10));
  const agora = opcoes.agora ?? new Date();

  // Filtro do vendedor: só entram no cálculo os dias que ele deixou marcados.
  const diasIncluidos = new Set(
    (opcoes.diasIncluidos && opcoes.diasIncluidos.length > 0
      ? opcoes.diasIncluidos
      : SEMANA.map((s) => s.dia)
    ).filter((dia) => dia >= 0 && dia <= 6)
  );

  const fim = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const inicio = new Date(fim);
  inicio.setDate(inicio.getDate() - (historicoDias - 1));

  const chaveInicio = chaveDia(inicio);
  const chaveFim = chaveDia(fim);

  const noIntervalo = pedidos.filter(
    (p) =>
      p.chave >= chaveInicio &&
      p.chave <= chaveFim &&
      diasIncluidos.has(p.data.getDay())
  );

  // Quantas vezes cada dia da semana existe na janela (denominador honesto).
  const ocorrencias = new Map<number, number>();
  diasDoIntervalo(inicio, fim).forEach((dia) => {
    if (!diasIncluidos.has(dia.getDay())) return;
    ocorrencias.set(dia.getDay(), (ocorrencias.get(dia.getDay()) || 0) + 1);
  });

  const porDia = new Map<number, { itens: number; pedidos: number }>();
  const produtosPorDia = new Map<number, Map<string, { nome: string; quantidade: number }>>();
  const porProduto = new Map<string, { nome: string; porDia: Map<number, number>; total: number }>();
  const porHora = new Map<number, { itens: number; pedidos: number }>();
  const semanas = new Set<string>();
  let totalItens = 0;

  noIntervalo.forEach((pedido) => {
    const dia = pedido.data.getDay();
    const itensPedido = Object.values(pedido.itens).reduce(
      (soma, item) => soma + (Number(item.quantidade) || 0),
      0
    );
    totalItens += itensPedido;

    const acumuladoDia = porDia.get(dia) || { itens: 0, pedidos: 0 };
    acumuladoDia.itens += itensPedido;
    acumuladoDia.pedidos += 1;
    porDia.set(dia, acumuladoDia);

    const mapaDia = produtosPorDia.get(dia) || new Map();
    Object.entries(pedido.itens).forEach(([id, item]) => {
      const qtd = Number(item.quantidade) || 0;
      if (!id || qtd <= 0) return;
      const nome = item.nome || 'Lanche';

      const registroDia = mapaDia.get(id) || { nome, quantidade: 0 };
      registroDia.quantidade += qtd;
      mapaDia.set(id, registroDia);

      const registroProduto = porProduto.get(id) || { nome, porDia: new Map(), total: 0 };
      registroProduto.porDia.set(dia, (registroProduto.porDia.get(dia) || 0) + qtd);
      registroProduto.total += qtd;
      porProduto.set(id, registroProduto);
    });
    produtosPorDia.set(dia, mapaDia);

    const hora = pedido.data.getHours();
    const acumuladoHora = porHora.get(hora) || { itens: 0, pedidos: 0 };
    acumuladoHora.itens += itensPedido;
    acumuladoHora.pedidos += 1;
    porHora.set(hora, acumuladoHora);

    semanas.add(chaveSemana(pedido.data));
  });

  const diasBase = SEMANA.map((info) => {
    const occ = ocorrencias.get(info.dia) || 0;
    const acumulado = porDia.get(info.dia) || { itens: 0, pedidos: 0 };
    const mapaDia = produtosPorDia.get(info.dia) || new Map();
    const totalDoDia = Array.from(mapaDia.values()).reduce((soma, r) => soma + r.quantidade, 0);

    const produtos: ProdutoDoDia[] = Array.from(mapaDia.entries())
      .map(([id, r]) => ({
        id,
        nome: r.nome,
        quantidade: r.quantidade,
        participacao: totalDoDia > 0 ? r.quantidade / totalDoDia : 0,
      }))
      .sort((a, b) => b.quantidade - a.quantidade);

    return {
      ...info,
      incluido: diasIncluidos.has(info.dia),
      itens: acumulado.itens,
      pedidos: acumulado.pedidos,
      ocorrencias: occ,
      mediaItens: occ > 0 ? acumulado.itens / occ : 0,
      mediaPedidos: occ > 0 ? acumulado.pedidos / occ : 0,
      intensidade: 0,
      produtos,
    };
  });

  const maiorMedia = Math.max(0, ...diasBase.map((d) => d.mediaItens));
  const dias: ResumoDiaSemana[] = diasBase.map((d) => ({
    ...d,
    intensidade: maiorMedia > 0 ? d.mediaItens / maiorMedia : 0,
  }));

  const concentracao: ConcentracaoProduto[] = Array.from(porProduto.entries())
    .filter(([, r]) => r.total >= minimoConcentracao)
    .map(([id, r]) => {
      const ordenados = Array.from(r.porDia.entries()).sort((a, b) => b[1] - a[1]);
      const [principalDia, principalQtd] = ordenados[0] ?? [null, 0];
      const [segundoDia, segundoQtd] = ordenados[1] ?? [null, 0];
      const nomeDe = (dia: number | null) =>
        dia === null ? '' : SEMANA.find((s) => s.dia === dia)?.referencia || '';

      return {
        id,
        nome: r.nome,
        quantidade: r.total,
        principalDia: principalDia ?? -1,
        principalDiaNome: nomeDe(principalDia),
        participacaoPrincipal: r.total > 0 ? principalQtd / r.total : 0,
        segundoDia: segundoDia ?? -1,
        segundoDiaNome: nomeDe(segundoDia),
        participacaoTopDois: r.total > 0 ? (principalQtd + segundoQtd) / r.total : 0,
      };
    })
    .sort(
      (a, b) => b.participacaoTopDois - a.participacaoTopDois || b.quantidade - a.quantidade
    );

  let horarioPico: HorarioPico | null = null;
  for (const [hora, acumulado] of porHora.entries()) {
    const mediaPedidos = acumulado.pedidos / historicoDias;
    if (!horarioPico || mediaPedidos > horarioPico.mediaPedidos) {
      horarioPico = {
        hora,
        pedidos: acumulado.pedidos,
        itens: acumulado.itens,
        mediaPedidos,
        mediaItens: acumulado.itens / historicoDias,
      };
    }
  }

  const semanasComDados = semanas.size;
  const poucosDados = semanasComDados < 3;
  const totalPedidos = noIntervalo.length;

  const tickets: Ticket[] = [];

  if (totalPedidos > 0 && poucosDados) {
    tickets.push({
      id: 'poucos-dados',
      emoji: '⚠️',
      titulo: 'Poucos dados ainda',
      texto: `Só há ${semanasComDados} ${semanasComDados === 1 ? 'semana' : 'semanas'} com vendas. As médias ficam mais confiáveis a partir de 4 semanas.`,
      sugestao: 'Use os números como tendência, não como regra fechada.',
      tom: 'atencao',
    });
  }

  const comDados = dias.filter((d) => d.ocorrencias > 0);
  const forte = [...comDados].sort((a, b) => b.mediaItens - a.mediaItens)[0];
  const fraco = [...comDados].sort((a, b) => a.mediaItens - b.mediaItens)[0];

  if (forte && forte.mediaItens > 0) {
    tickets.push({
      id: 'dia-forte',
      emoji: '📈',
      titulo: `${forte.nome} é o dia de maior demanda`,
      texto: `Média de ${numero(forte.mediaItens)} ${forte.mediaItens === 1 ? 'item' : 'itens'} por ${forte.referencia}.`,
      sugestao: `Programe a produção para ${forte.referencia}: é o dia que mais precisa de estoque.`,
      tom: 'positivo',
    });
  }

  if (
    forte &&
    fraco &&
    forte.dia !== fraco.dia &&
    forte.mediaItens > 0 &&
    fraco.mediaItens < forte.mediaItens
  ) {
    const abaixo = Math.round((1 - fraco.mediaItens / forte.mediaItens) * 100);
    tickets.push({
      id: 'dia-fraco',
      emoji: '📉',
      titulo: `${fraco.nome} é o dia mais fraco`,
      texto: `Média de ${numero(fraco.mediaItens)} ${fraco.mediaItens === 1 ? 'item' : 'itens'}, ${abaixo}% abaixo de ${forte.referencia}.`,
      sugestao: 'Aproveite para reduzir a produção ou testar uma promoção neste dia.',
      tom: 'atencao',
    });
  }

  const diaDestaque = [...comDados]
    .filter((d) => d.produtos.length > 0)
    .sort((a, b) => b.mediaItens - a.mediaItens)[0];
  const produtoDoDia = diaDestaque?.produtos[0];

  if (diaDestaque && produtoDoDia && produtoDoDia.participacao >= 0.4 && produtoDoDia.quantidade >= 3) {
    const pct = Math.round(produtoDoDia.participacao * 100);
    const producao = Math.max(1, Math.round(diaDestaque.mediaItens * produtoDoDia.participacao));
    tickets.push({
      id: 'produto-do-dia',
      emoji: '🍔',
      titulo: `${diaDestaque.nome}: ${produtoDoDia.nome} lidera`,
      texto: `${produtoDoDia.nome} responde por ${pct}% dos itens vendidos na ${diaDestaque.referencia}.`,
      sugestao: `Separe cerca de ${producao} ${producao === 1 ? 'unidade' : 'unidades'} de ${produtoDoDia.nome} para ${diaDestaque.referencia}.`,
      tom: 'neutro',
    });
  }

  const concentrado = concentracao.find((c) => c.participacaoTopDois >= 0.6);
  if (concentrado) {
    const pct = Math.round(concentrado.participacaoTopDois * 100);
    tickets.push({
      id: 'produto-concentrado',
      emoji: '🎯',
      titulo: `${concentrado.nome} tem dia certo`,
      texto: `${pct}% das vendas acontecem ${textoDoisDias(concentrado)}.`,
      sugestao: `Concentre a produção de ${concentrado.nome} nesses dias.`,
      tom: 'neutro',
    });
  }

  if (horarioPico && horarioPico.mediaPedidos > 0) {
    const hora = horarioPico.hora;
    const proxima = (hora + 1) % 24;
    tickets.push({
      id: 'horario-pico',
      emoji: '⏰',
      titulo: `Pico entre ${hora}h e ${proxima}h`,
      texto: `Média de ${numero(horarioPico.mediaPedidos)} ${horarioPico.mediaPedidos === 1 ? 'pedido' : 'pedidos'} por dia nesse horário.`,
      sugestao: `Deixe os lanches pré-montados antes das ${hora}h.`,
      tom: 'neutro',
    });
  }

  return {
    historicoInicio: inicio,
    historicoFim: fim,
    historicoDias,
    semanasComDados,
    poucosDados,
    totalItens,
    totalPedidos,
    dias,
    concentracao,
    horarioPico,
    tickets,
  };
}
