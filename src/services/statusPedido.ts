/**
 * Status de `pedidos/{id}` e quem depende de cada conjunto.
 *
 * O ciclo tem uma etapa só de venda: o pedido nasce aguardando pagamento, o PIX
 * confirmado vira `pago` e a leitura do QR Code pelo vendedor encerra o
 * pedido como `retirado`. Encerrar na leitura é o que tira o pedido da lista de
 * pendentes, o registra para o gráfico de vendas e libera a avaliação do
 * comprador.
 *
 * `homologada` e `finalizado` são status antigos, de versões anteriores do
 * fluxo, que ainda existem em documentos já gravados — por isso continuam
 * valendo na leitura, para nenhum pedido antigo ficar preso.
 */

/** Pedidos que o vendedor ainda precisa entregar. */
export const STATUS_ENTREGAR = ['pendente', 'pago', 'homologada'] as const;

/** Pedidos já entregues: deixam de ser pendentes e viram venda no histórico. */
export const STATUS_CONCLUIDOS = ['retirado', 'finalizado'] as const;

/** Pedidos que nunca viraram venda e não devem entrar em gráfico ou lucro. */
export const STATUS_DESCARTADOS = ['aguardando_pagamento', 'cancelado', 'recusado'] as const;

/**
 * Status que contam como venda no dashboard. Inclui `homologada` para que
 * pedidos pagos no fluxo antigo não sumirem do histórico ao migrar.
 */
export const STATUS_VALIDOS = [...STATUS_CONCLUIDOS, 'homologada'] as const;

export function ehPedidoPendenteDeEntrega(status: string | undefined): boolean {
  return !!status && (STATUS_ENTREGAR as readonly string[]).includes(status);
}

/** Pedido entregue: some dos pendentes e libera a avaliação do comprador. */
export function ehPedidoConcluido(status: string | undefined): boolean {
  return !!status && (STATUS_CONCLUIDOS as readonly string[]).includes(status);
}

/**
 * Pedido em que o dinheiro realmente saiu do comprador: já passou pelo
 * pagamento (`pago`, ou entregue logo depois). Serve para contar gasto do
 * comprador — que já pagou, mesmo sem ter retirado — e é diferente de venda,
 * que só existe depois da retirada.
 */
export function ehPedidoPago(status: string | undefined): boolean {
  return !!status && !(STATUS_DESCARTADOS as readonly string[]).includes(status);
}

/**
 * "Meus pedidos" do comprador é só a fila do que ainda vai ser retirado: no
 * instante em que o pedido é entregue (leitura do QR), ele sai da aba e o
 * documento continua existindo no Firestore por causa das vendas do vendedor.
 *
 * Como a aba some junto com a retirada, a avaliação é oferecida na hora pelo
 * `MeusPedidos` — ver `deveAparecerEmMeusPedidos` e o aviso de avaliação.
 */
export function deveAparecerEmMeusPedidos(pedido: { status?: string } | null | undefined): boolean {
  if (!pedido) return false;
  return !ehPedidoConcluido(pedido.status);
}