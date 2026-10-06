import { useEffect, useMemo, useState } from 'react';
import { tempoPreparoDoPedido } from '../services/tempoPreparo';
import { ehPedidoConcluido } from '../services/statusPedido';
import type { Pedido } from '../types/models';

/** De quanto em quanto tempo a folha aberta reavalia se o lanche já ficou pronto. */
const INTERVALO_REAVALIACAO = 5_000;

const PREPARANDO_PADRAO = 'Seu lanche está sendo preparado pela nossa equipe.';
const PRONTO_PADRAO = 'Seu pedido está pronto! É só vir buscar no IF.';
const PRONTO_PRAZO_CUMPRIDO =
  'O tempo de preparo acabou: seu pedido está pronto! É só vir buscar no IF.';

export type EtapaPedido = {
  /** Índice da etapa ativa dentro de `ETAPAS_PADRAO` (3 = todas concluídas). */
  indice: number;
  descricaoPreparando: string;
  descricaoPronto: string;
};

/** Firestore grava Timestamp e o app grava Date: os dois viram epoch ms aqui. */
function instanteDe(valor: any): number | null {
  if (!valor) return null;
  if (typeof valor?.toMillis === 'function') return valor.toMillis();
  if (typeof valor?.toDate === 'function') return valor.toDate().getTime();

  const data = new Date(valor).getTime();
  return Number.isNaN(data) ? null : data;
}

function etapa(
  indice: number,
  descricaoPreparando = PREPARANDO_PADRAO,
  descricaoPronto = PRONTO_PADRAO
): EtapaPedido {
  return { indice, descricaoPreparando, descricaoPronto };
}

/**
 * Etapa visual do pedido. O status do Firestore só muda quando o vendedor
 * escaneia o QR, então o "preparando" e o "pronto" sao deduzidos do relógio:
 * passados os minutos de preparo do item mais demorado, o pedido já aparece
 * como pronto para retirada — sem mexer no banco.
 */
export function etapaDoPedido(pedido: Pedido | null, agora: number): EtapaPedido {
  if (!pedido) return etapa(0);

  const status = pedido.status ?? '';

  // Pedido já encerrado pelo vendedor: o status gravado manda.
  if (ehPedidoConcluido(status)) return etapa(3);
  if (status === 'homologada') return etapa(2);
  if (status !== 'pago' && status !== 'pendente') return etapa(0);

  // A contagem começa quando o PIX cai e, sem esse campo, quando o pedido foi criado.
  const inicio = instanteDe(pedido.pagoEm) ?? instanteDe(pedido.criadoEm);
  if (inicio === null) return etapa(1);

  const restante = inicio + tempoPreparoDoPedido(pedido) * 60_000 - agora;
  if (restante <= 0) return etapa(2, PREPARANDO_PADRAO, PRONTO_PRAZO_CUMPRIDO);

  const faltamMin = Math.max(1, Math.ceil(restante / 60_000));
  return etapa(1, `Seu lanche está sendo preparado · previsão de ${faltamMin} min.`);
}

/** Mesma conta de `etapaDoPedido`, mas com um relógio que anda sozinho. */
export function useEtapaPedido(pedido: Pedido | null): EtapaPedido {
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    if (!pedido) return;
    setAgora(Date.now());

    const intervalo = setInterval(() => setAgora(Date.now()), INTERVALO_REAVALIACAO);
    return () => clearInterval(intervalo);
  }, [pedido]);

  return useMemo(() => etapaDoPedido(pedido, agora), [pedido, agora]);
}
