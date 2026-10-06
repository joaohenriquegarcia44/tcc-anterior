import { doc, getDoc } from 'firebase/firestore';
import { db } from '../database/database';

/**
 * Regras do programa de fidelidade.
 *
 * O saldo é CRÉDITO EM REAIS guardado por vendedor em
 * `usuarios/{uid}.creditosFidelidade[vendedorId]`, e é gasto 1:1 no checkout.
 * A meta é a que o vendedor define em `usuarios/{vendedorId}.bonificacao`:
 * "a cada R$ 10 gastos, R$ 1 de crédito".
 *
 * O gasto que conta é ACUMULADO em `usuarios/{uid}.gastosFidelidade[vendedorId]`.
 * O crédito só é liberado quando o bloco fecha: R$ 4 + R$ 4 com meta de R$ 8 já
 * rendem o prêmio, porque o que sobrou do pedido anterior continua valendo.
 *
 * Não existe "ponto" guardado em lugar nenhum: o campo legado
 * `usuarios/{uid}.pontos` é escrito como 0 no cadastro e nunca atualizado.
 * Por isso as telas falam em crédito, e não em pontos.
 */

/** Reais necessários para liberar um bloco de crédito, quando o vendedor não configura. */
export const REAIS_POR_PONTO_PADRAO = 5;

/** Crédito em reais por bloco, quando o vendedor não configura. */
export const CREDITO_PADRAO = 0.5;

export type Bonificacao = {
  /** Reais necessários para liberar um bloco de crédito (a meta do vendedor). */
  reaisGasto: number;
  /** Crédito em reais concedido por bloco cheio. */
  reaisDesconto: number;
};

/** Retrato da meta do vendedor guardado junto do gasto, para a tela do cliente. */
export type MetaFidelidade = {
  meta: number;
  premio: number;
  gasto: number;
  /** Reais já gastos dentro do bloco que está em andamento. */
  noBloco: number;
  /** Reais que ainda faltam para fechar o bloco e liberar o prêmio. */
  falta: number;
  /** 0 a 1: quanto do bloco atual já foi cumprido. */
  fracao: number;
  /** Blocos fechados até agora. */
  blocos: number;
  /** Crédito conquistado com os blocos já fechados. */
  creditConquistado: number;
  /** Com pelo menos um bloco fechado o cliente já pode usar o desconto. */
  liberado: boolean;
};

const BONIFICACAO_PADRAO: Bonificacao = {
  reaisGasto: REAIS_POR_PONTO_PADRAO,
  reaisDesconto: CREDITO_PADRAO,
};

/**
 * Cada campo cai no padrão por conta própria: um vendedor pode ter configurado
 * só `reaisGasto` e ainda assim receber o `reaisDesconto` padrão.
 */
export function bonificacaoDoVendedor(bruto: any): Bonificacao {
  return {
    reaisGasto:
      typeof bruto?.reaisGasto === 'number' && bruto.reaisGasto > 0
        ? bruto.reaisGasto
        : BONIFICACAO_PADRAO.reaisGasto,
    reaisDesconto:
      typeof bruto?.reaisDesconto === 'number' && bruto.reaisDesconto >= 0
        ? bruto.reaisDesconto
        : BONIFICACAO_PADRAO.reaisDesconto,
  };
}

export function bonificacaoDe(vendedorId: string, bonificacoes: Record<string, Bonificacao>): Bonificacao {
  return bonificacoes?.[vendedorId] ?? BONIFICACAO_PADRAO;
}

/**
 * Subtotal separado por vendedor. O crédito é sempre calculado por vendedor,
 * nunca sobre o total do carrinho: dois vendedores não somam blocos juntos.
 */
export function subtotaisPorVendedor(cart: any[]): Record<string, number> {
  const mapa: Record<string, number> = {};

  (cart || []).forEach((item: any) => {
    if (!item?.userId) return;
    const preco = Number(item.preco) || 0;
    const quantidade = Number(item.quantidade) || 0;
    mapa[item.userId] = (mapa[item.userId] || 0) + preco * quantidade;
  });

  return mapa;
}

/**
 * Crédito a ganhar com UM pedido, somando o que já foi gasto antes.
 *
 * É aqui que a meta é cumprida de verdade: o prêmio só aparece quando o gasto
 * acumulado cruza a meta, e o bloco que já tinha rendido não é pago de novo.
 * Ex.: meta R$ 10 → prêmio R$ 1. Gastou R$ 7 e pediu R$ 4, ganha R$ 1.
 */
export function creditoDoPedido(
  gastoAnterior: number,
  subtotal: number,
  bonificacao: Bonificacao
): number {
  const meta = bonificacaoDoVendedor(bonificacao);
  const antes = Math.max(0, Number(gastoAnterior) || 0);
  const depois = antes + Math.max(0, Number(subtotal) || 0);

  const blocosAntes = Math.floor(antes / meta.reaisGasto);
  const blocosDepois = Math.floor(depois / meta.reaisGasto);

  return Math.max(0, blocosDepois - blocosAntes) * meta.reaisDesconto;
}

/** Situação do cliente rumo à meta: quanto já gastou, quanto falta e se liberou. */
export function progressoDaMeta(gasto: number, bonificacao: Bonificacao): MetaFidelidade {
  const { reaisGasto, reaisDesconto } = bonificacaoDoVendedor(bonificacao);
  const gastoTotal = Math.max(0, Number(gasto) || 0);

  const blocos = Math.floor(gastoTotal / reaisGasto);
  const noBloco = gastoTotal % reaisGasto;

  return {
    meta: reaisGasto,
    premio: reaisDesconto,
    gasto: gastoTotal,
    noBloco,
    falta: Math.max(0, reaisGasto - noBloco),
    fracao: Math.min(1, noBloco / reaisGasto),
    blocos,
    creditConquistado: blocos * reaisDesconto,
    liberado: blocos > 0,
  };
}

/**
 * Progresso a partir do documento do comprador (`usuarios/{uid}`). O app tem um
 * vendedor só, então o primeiro registro encontrado é a meta vigente.
 * Devolve null enquanto o cliente nunca fez pedido, ou seja, ainda não tem meta.
 */
export function progressoDoUsuario(usuario: any): MetaFidelidade | null {
  const gastos = usuario?.gastosFidelidade || {};
  const metas = usuario?.metasFidelidade || {};
  const vendedorId = Object.keys(metas)[0] ?? Object.keys(gastos)[0];
  if (!vendedorId) return null;

  return progressoDaMeta(gastos[vendedorId], bonificacaoDoVendedor(metas[vendedorId]));
}

export function somaCreditos(mapa: Record<string, number>): number {
  return Object.values(mapa || {}).reduce((soma, v) => soma + (Number(v) || 0), 0);
}

/**
 * Lê a bonificação de cada vendedor do carrinho. Quem não responder (documento
 * inexistente, sem permissão ou offline) fica com o padrão.
 */
export async function carregarBonificacoes(vendedoresIds: string[]): Promise<Record<string, Bonificacao>> {
  const mapa: Record<string, Bonificacao> = {};

  await Promise.all(
    (vendedoresIds || []).map(async (vendedorId) => {
      try {
        const snapshot = await getDoc(doc(db, 'usuarios', vendedorId));
        if (snapshot.exists()) {
          mapa[vendedorId] = bonificacaoDoVendedor(snapshot.data().bonificacao);
        }
      } catch (error: any) {
        console.log('Não foi possível ler a bonificação do vendedor:', vendedorId, error?.message || error);
      }
    })
  );

  return mapa;
}