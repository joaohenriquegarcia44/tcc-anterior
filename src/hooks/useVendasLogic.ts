import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { db, auth } from '../database/database';
import { STATUS_VALIDOS } from '../services/statusPedido';
import {
  analisarDemanda,
  chaveDia,
  paraData,
  type PedidoAnalise,
  type ResultadoAnalise,
} from '../services/analiseDemanda';

export { STATUS_VALIDOS };

/** Quantas semanas de histórico alimentam a análise de demanda (média por dia da semana). */
const HISTORICO_DIAS = 84;

/** Janelas oferecidas no seletor de período. */
export const PERIODOS = [
  { dias: 7, rotulo: 'Últimos 7 dias' },
  { dias: 30, rotulo: 'Últimos 30 dias' },
  { dias: 90, rotulo: 'Últimos 90 dias' },
];

/** Todos os dias da semana, começando na segunda (ordem de leitura). */
const TODOS_OS_DIAS = [1, 2, 3, 4, 5, 6, 0];

export type PontoVenda = {
  data: Date;
  label: string;
  valor: number;
  pedidos: number;
};

export type ProdutoVendido = {
  id: string;
  nome: string;
  imagem?: string;
  quantidade: number;
  variacao: number;
};

function rotuloDia(d: Date): string {
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}`;
}

export function formatarMoeda(valor: number): string {
  return (Number(valor) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatarPercentual(valor: number): string {
  const v = Math.round(Number(valor) || 0);
  return `${v > 0 ? '+' : ''}${v}%`;
}

/**
 * Dashboard de vendas do vendedor/administrador.
 *
 * Traz os pedidos do próprio usuário (`vendedorId` == uid), agrupa por dia e
 * compara o período escolhido com a janela imediatamente anterior, do mesmo
 * tamanho. A média é sempre total ÷ dias do período — dias sem venda contam
 * como zero, que é o que o dono da lancheria espera ver.
 */
export function useVendasLogic(navigation: any) {
  const [dias, setDias] = useState(30);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [permitido, setPermitido] = useState(false);
  const [vendas, setVendas] = useState<PedidoAnalise[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [diasIncluidos, setDiasIncluidos] = useState<number[]>(TODOS_OS_DIAS);
  const [recarregar, setRecarregar] = useState(0);

  // 1 · Permissão: só quem tem usuarios/{uid}.papel === 'admin' entra aqui.
  useEffect(() => {
    let vivo = true;

    async function verificarPermissao() {
      const user = auth.currentUser;
      if (!user) {
        navigation.replace('Login');
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'usuarios', user.uid));
        if (!vivo) return;
        if (snap.data()?.papel !== 'admin') {
          Alert.alert('Acesso negado', 'Você não tem permissão para acessar esta área.');
          navigation.goBack();
          return;
        }
        setPermitido(true);
      } catch {
        if (!vivo) return;
        Alert.alert('Acesso negado', 'Não foi possível validar seu acesso.');
        navigation.goBack();
      }
    }

    verificarPermissao();
    return () => {
      vivo = false;
    };
  }, [navigation]);

  // Assinatura em tempo real: cada pagamento confirmado (status `pago`) entra
  // no painel na hora, sem depender da retirada nem de refresh manual.
  useEffect(() => {
    if (!permitido) return;

    const user = auth.currentUser;
    if (!user) return;

    let ativo = true;
    setErro(null);

    // Período atual + anterior para comparar (2x a janela). Nunca menos que
    // o histórico mínimo: os tickets por dia da semana precisam de semanas
    // suficientes mesmo quando o seletor está em 7 dias.
    const limite = new Date();
    limite.setHours(0, 0, 0, 0);
    limite.setDate(limite.getDate() - Math.max(dias * 2, HISTORICO_DIAS));

    const q = query(
      collection(db, 'pedidos'),
      where('vendedorId', '==', user.uid),
      where('status', 'in', STATUS_VALIDOS),
      where('criadoEm', '>=', limite)
    );

    const inscricao = onSnapshot(
      q,
      (snapshot) => {
        if (!ativo) return;

        const brutas: PedidoAnalise[] = [];
        snapshot.docs.forEach((doc) => {
          const pedido: any = doc.data();
          const data = paraData(pedido.criadoEm);
          if (!data) return;

          // Os itens vêm desnormalizados no pedido (nome e imagem inclusos),
          // então não precisamos buscar na coleção lanches.
          const itens: PedidoAnalise['itens'] = {};
          (Array.isArray(pedido.lanches) ? pedido.lanches : []).forEach((item: any) => {
            const qtd = Number(item?.quantidade) || 0;
            if (!item?.id || qtd <= 0) return;
            itens[item.id] = {
              nome: item.nome || 'Lanche',
              imagem: item.imagem || undefined,
              quantidade: (itens[item.id]?.quantidade || 0) + qtd,
            };
          });

          brutas.push({
            data,
            chave: chaveDia(data),
            total: Number(pedido.total) || 0,
            itens,
          });
        });

        setVendas(brutas);
        setCarregando(false);
        setAtualizando(false);
      },
      (e: any) => {
        if (!ativo) return;
        console.log('Erro ao carregar vendas:', e);
        // O Firestore recusa a consulta enquanto o índice composto não existe;
        // esconder isso atrás de um "erro genérico" só custava tempo de depuração.
        const mensagem =
          typeof e?.message === 'string' && /index|índice/i.test(e.message)
            ? 'Falta um índice no Firestore para esta consulta. Rode: firebase deploy --only firestore:indexes'
            : 'Não foi possível carregar suas vendas agora.';
        setErro(mensagem);
        setCarregando(false);
        setAtualizando(false);
      }
    );

    return () => {
      ativo = false;
      inscricao();
    };
  }, [permitido, dias, recarregar]);

  // 2 · Séries diárias — um bucket por dia do período, zerados quando não houve venda.
  const serie = useMemo<PontoVenda[]>(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const inicio = new Date(hoje);
    inicio.setDate(inicio.getDate() - (dias - 1));

    const porDia = new Map<string, { data: Date; valor: number; pedidos: number }>();
    for (let i = 0; i < dias; i++) {
      const d = new Date(inicio);
      d.setDate(inicio.getDate() + i);
      porDia.set(chaveDia(d), { data: d, valor: 0, pedidos: 0 });
    }

    vendas.forEach((venda) => {
      const bucket = porDia.get(venda.chave);
      if (!bucket) return;
      bucket.valor += venda.total;
      bucket.pedidos += 1;
    });

    return Array.from(porDia.values()).map((b) => ({
      data: b.data,
      label: rotuloDia(b.data),
      valor: b.valor,
      pedidos: b.pedidos,
    }));
  }, [vendas, dias]);

  // 3 · Totais do período e da janela anterior de mesmo tamanho.
  const resumo = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const inicio = new Date(hoje);
    inicio.setDate(inicio.getDate() - (dias - 1));
    const anterior = new Date(hoje);
    anterior.setDate(anterior.getDate() - (dias * 2 - 1));

    const chaveInicio = chaveDia(inicio);
    const chaveAnterior = chaveDia(anterior);

    let total = 0;
    let pedidos = 0;
    let totalAnterior = 0;
    let pedidosAnterior = 0;

    vendas.forEach((venda) => {
      if (venda.chave >= chaveInicio) {
        total += venda.total;
        pedidos += 1;
      } else if (venda.chave >= chaveAnterior) {
        totalAnterior += venda.total;
        pedidosAnterior += 1;
      }
    });

    const media = total / dias;
    const mediaAnterior = totalAnterior / dias;

    return {
      total,
      pedidos,
      totalAnterior,
      pedidosAnterior,
      media,
      mediaAnterior,
      variacao:
        mediaAnterior > 0
          ? ((media - mediaAnterior) / mediaAnterior) * 100
          : total > 0
            ? 100
            : 0,
    };
  }, [vendas, dias]);

  // 4 · Produtos mais vendidos no período, com o mesmo comparativo.
  const topProdutos = useMemo<ProdutoVendido[]>(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const inicio = new Date(hoje);
    inicio.setDate(inicio.getDate() - (dias - 1));
    // A janela anterior precisa ser só do mesmo tamanho: como agora buscamos
    // mais histórico para a análise de demanda, sem este limite a "variação"
    // compararia o período com meses de vendas antigas.
    const anterior = new Date(hoje);
    anterior.setDate(anterior.getDate() - (dias * 2 - 1));
    const chaveInicio = chaveDia(inicio);
    const chaveAnterior = chaveDia(anterior);

    const mapa = new Map<string, { nome: string; imagem?: string; atual: number; anterior: number }>();

    vendas.forEach((venda) => {
      const dentroDoPeriodo = venda.chave >= chaveInicio;
      const naJanelaAnterior = venda.chave >= chaveAnterior && venda.chave < chaveInicio;
      Object.entries(venda.itens).forEach(([id, item]) => {
        const registro = mapa.get(id) || {
          nome: item.nome,
          imagem: item.imagem,
          atual: 0,
          anterior: 0,
        };
        if (dentroDoPeriodo) registro.atual += item.quantidade;
        else if (naJanelaAnterior) registro.anterior += item.quantidade;
        mapa.set(id, registro);
      });
    });

    return Array.from(mapa.entries())
      .map(([id, r]) => ({
        id,
        nome: r.nome,
        imagem: r.imagem,
        quantidade: r.atual,
        variacao:
          r.anterior > 0 ? ((r.atual - r.anterior) / r.anterior) * 100 : r.atual > 0 ? 100 : 0,
      }))
      .filter((p) => p.quantidade > 0)
      .sort((a, b) => b.quantidade - a.quantidade)
      .slice(0, 6);
  }, [vendas, dias]);

  // 5 · Análise de demanda: acompanha o período escolhido (7/30/90) e o filtro
  // de dias da semana que o vendedor marcou.
  const analise = useMemo<ResultadoAnalise>(
    () => analisarDemanda(vendas, { historicoDias: dias, diasIncluidos }),
    [vendas, dias, diasIncluidos]
  );

  const periodo = useMemo(
    () => PERIODOS.find((p) => p.dias === dias) || PERIODOS[1],
    [dias]
  );

  function trocarPeriodo(novoDias: number) {
    if (novoDias !== dias) setDias(novoDias);
  }

  /** Liga/desliga um dia da semana no cálculo (nunca deixa ficar vazio). */
  const alternarDiaIncluido = useCallback((dia: number) => {
    setDiasIncluidos((prev) => {
      if (prev.includes(dia)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== dia);
      }
      return [...prev, dia];
    });
  }, []);

  const atualizar = useCallback(() => {
    setAtualizando(true);
    setRecarregar((n) => n + 1);
  }, []);

  return {
    carregando,
    atualizando,
    permitido,
    erro,
    dias,
    periodo,
    trocarPeriodo,
    diasIncluidos,
    alternarDiaIncluido,
    atualizar,
    resumo,
    serie,
    topProdutos,
    analise,
  };
}
