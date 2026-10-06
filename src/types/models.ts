/**
 * Documento do Firestore com o id do documento mesclado aos campos.
 * O `doc.data()` devolve apenas um indice de assinatura, entao ao espalhar
 * num objeto literal o TypeScript infere somente `{ id: string }` e perde
 * as demais propriedades. Tipar o destino preserva o acesso a elas.
 */
export type DocumentoFirestore = {
  id: string;
  [campo: string]: any;
};

/** Linha de item gravada em `pedidos/{id}.lanches` por `useConfirmarPedidoLogic`. */
export type ItemPedido = {
  id: string;
  nome: string;
  preco: number;
  quantidade: number;
  imagem?: string;
  localRetirada?: string;
  /** Texto livre do cardápio ("15", "15-25"): base do "preparando" virando "pronto". */
  tempoPreparo?: string | number;
};

/** Documento da colecao `pedidos` usado pelas telas do comprador. */
export type Pedido = DocumentoFirestore & {
  compradorId?: string;
  compradorNome?: string;
  vendedorId?: string;
  /** Opcional: documentos antigos podem nao ter a lista de itens gravada. */
  lanches?: ItemPedido[];
  subtotal?: number;
  descontoPontos?: number;
  descontoCombo?: number;
  total?: number;
  dataRetirada?: any;
  metodoPagamento?: string;
  pontosGanhos?: number;
  status?: string;
  /** Gravado pelo webhook do Mercado Pago: início da contagem do preparo. */
  pagoEm?: any;
  qrCode?: string;
  codigoNumerico?: string;
  avaliado?: boolean;
  criadoEm?: any;
};
