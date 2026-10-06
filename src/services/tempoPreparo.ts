import type { Pedido } from '../types/models';

/** Prazo assumido quando o lanche nunca teve tempo de preparo informado. */
export const PREPARO_PADRAO_MIN = 20;

/**
 * O tempo de preparo é texto livre no cardápio ("15", "15-25", "15 a 25 min").
 * Devolve o primeiro número encontrado, ou null quando não há prazo utilizável.
 */
export function minutosDePreparo(tempo: unknown): number | null {
  if (typeof tempo === 'number' && !Number.isNaN(tempo)) return tempo > 0 ? tempo : null;
  if (typeof tempo !== 'string') return null;

  const achado = tempo.match(/\d+/);
  if (!achado) return null;

  const minutos = parseInt(achado[0], 10);
  return Number.isNaN(minutos) || minutos <= 0 ? null : minutos;
}

/**
 * Quanto tempo o pedido inteiro leva: o item mais demorado define o prazo,
 * porque um pedido só fica pronto quando todos os itens estiverem prontos.
 */
export function tempoPreparoDoPedido(pedido: Pedido | null | undefined): number {
  const tempos = (pedido?.lanches || [])
    .map((item) => minutosDePreparo(item?.tempoPreparo))
    .filter((minutos): minutos is number => minutos !== null);

  return tempos.length ? Math.max(...tempos) : PREPARO_PADRAO_MIN;
}
