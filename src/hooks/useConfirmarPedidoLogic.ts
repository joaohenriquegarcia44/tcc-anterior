import { useContext, useState, useEffect, useMemo } from 'react';
import { Alert } from 'react-native';
import { CartContext } from '../services/CartContext';
import { auth, db } from '../database/database';
import { collection, addDoc, doc, getDoc, updateDoc } from 'firebase/firestore';
import {
  Bonificacao,
  bonificacaoDe,
  carregarBonificacoes,
  creditoDoPedido,
  progressoDaMeta,
  somaCreditos,
  subtotaisPorVendedor,
} from '../services/fidelidade';

export function useConfirmarPedidoLogic(route: any, navigation: any) {
  const dataRecebida = route.params?.dataRetirada;

  const { cart, marcarComoPedido } = useContext(CartContext);
  const [metodoPagamento] = useState<string>('pix');
  const [userData, setUserData] = useState<any>({});
  const [usandoPontos, setUsandoPontos] = useState(false);
  const [processandoPix, setProcessandoPix] = useState(false);
  const [configsVendedores, setConfigsVendedores] = useState<Record<string, Bonificacao>>({});
  const [creditosFidelidade, setCreditosFidelidade] = useState<Record<string, number>>({});
  /** Gasto acumulado por vendedor: é contra ele que a meta é cumprida. */
  const [gastosFidelidade, setGastosFidelidade] = useState<Record<string, number>>({});

  // 🔥 Vendedores envolvidos neste pedido
  const vendedoresIds = useMemo(() => Array.from(new Set(cart.map((i: any) => i.userId).filter(Boolean))) as string[], [cart]);

  // 🔥 Subtotal por vendedor
  const subtotalPorVendedor = useMemo(() => subtotaisPorVendedor(cart), [cart]);

  // 🔥 Valores derivados do carrinho (calculados com useMemo para performance e reatividade)
  const total = useMemo(() => {
    const soma = Object.values(subtotalPorVendedor).reduce((s, v) => s + (v || 0), 0);
    console.log('📊 Total calculado:', soma); // 🔍 Log para debug (pode remover depois)
    return soma;
  }, [subtotalPorVendedor]);

  // 🔥 Bonificação (desconto de fidelidade) disponível por vendedor
  const descontoDisponivelPorVendedor = useMemo(() => {
    const map: Record<string, number> = {};
    vendedoresIds.forEach((vendedorId: string) => {
      const subtotal = subtotalPorVendedor[vendedorId] || 0;
      const credit = creditosFidelidade[vendedorId] || 0;
      map[vendedorId] = Math.min(credit, subtotal);
    });
    return map;
  }, [vendedoresIds, creditosFidelidade, subtotalPorVendedor]);

  const descontoDisponivel = useMemo(() => somaCreditos(descontoDisponivelPorVendedor), [descontoDisponivelPorVendedor]);

  const descontoPontos = useMemo(() => {
    if (!usandoPontos) return 0;
    return Math.min(total, descontoDisponivel);
  }, [usandoPontos, total, descontoDisponivel]);

  // 🔥 Desconto de combo (montado na Home) por vendedor
  const descontoComboPorVendedor = useMemo(() => {
    const map: Record<string, number> = {};
    cart.forEach((item: any) => {
      if (!item.userId) return;
      const parcela = Number(item.descontoCombo) || 0;
      if (parcela <= 0) return;
      map[item.userId] = (map[item.userId] || 0) + parcela;
    });
    return map;
  }, [cart]);

  const descontoCombo = useMemo(
    () => Object.values(descontoComboPorVendedor).reduce((s, v) => s + (v || 0), 0),
    [descontoComboPorVendedor]
  );

  // 🔥 Crédito (R$) que este pedido rende por vendedor: a meta só fecha quando o
  // gasto acumulado do cliente passa de `reaisGasto`.
  const bonificacaoGanhadaPorVendedor = useMemo(() => {
    const map: Record<string, number> = {};
    vendedoresIds.forEach((vendedorId: string) => {
      map[vendedorId] = creditoDoPedido(
        gastosFidelidade[vendedorId] || 0,
        subtotalPorVendedor[vendedorId] || 0,
        bonificacaoDe(vendedorId, configsVendedores)
      );
    });
    return map;
  }, [vendedoresIds, gastosFidelidade, subtotalPorVendedor, configsVendedores]);

  const pontosGanhos = useMemo(() => somaCreditos(bonificacaoGanhadaPorVendedor), [bonificacaoGanhadaPorVendedor]);

  /**
   * Quanto ainda falta para a meta fechar, já contando este pedido. Só é usado
   * para explicar o bloqueio: com a meta cumprida existe crédito e o botão aparece.
   */
  const faltaParaMeta = useMemo(() => {
    return vendedoresIds.reduce((soma: number, vendedorId: string) => {
      const bonificacao = bonificacaoDe(vendedorId, configsVendedores);
      const gasto = (gastosFidelidade[vendedorId] || 0) + (subtotalPorVendedor[vendedorId] || 0);
      return soma + progressoDaMeta(gasto, bonificacao).falta;
    }, 0);
  }, [vendedoresIds, configsVendedores, gastosFidelidade, subtotalPorVendedor]);

  const totalComDesconto = useMemo(() => total - descontoPontos, [total, descontoPontos]);
  const descontoComboTotal = useMemo(() => Math.min(descontoCombo, total), [descontoCombo, total]);
  const totalFinal = useMemo(
    () => Math.max(0, totalComDesconto - descontoComboTotal),
    [totalComDesconto, descontoComboTotal]
  );

  useEffect(() => {
    carregarDadosUsuario();
  }, []);

  async function carregarDadosUsuario() {
    if (!auth.currentUser) return;
    try {
      const userDoc = await getDoc(doc(db, 'usuarios', auth.currentUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        setUserData(data);
        setCreditosFidelidade(data.creditosFidelidade || {});
        setGastosFidelidade(data.gastosFidelidade || {});
        setConfigsVendedores(await carregarBonificacoes(vendedoresIds));
      }
    } catch (error) {
      console.log(error);
    }
  }

  function gerarCodigoNumerico() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  function calcularDataRetirada() {
    if (dataRecebida) return new Date(dataRecebida);
    const hoje = new Date();
    let dataRetirada = new Date(hoje);
    dataRetirada.setDate(hoje.getDate() + 1);
    if (dataRetirada.getDay() === 6) dataRetirada.setDate(dataRetirada.getDate() + 2);
    else if (dataRetirada.getDay() === 0) dataRetirada.setDate(dataRetirada.getDate() + 1);
    return dataRetirada;
  }

  function formatarData(data: Date) {
    const dias = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    return `${dias[data.getDay()]}, ${data.getDate().toString().padStart(2, '0')}/${(data.getMonth() + 1).toString().padStart(2, '0')}`;
  }

  function toggleUsarPontos() {
    if (descontoDisponivel <= 0) {
      Alert.alert(
        'Crédito ainda não liberado',
        faltaParaMeta > 0
          ? `Gaste mais R$ ${faltaParaMeta.toFixed(2)} para completar a meta e liberar seu crédito de fidelidade.`
          : 'Você ainda não tem crédito de fidelidade para usar neste pedido.'
      );
      return;
    }
    setUsandoPontos(!usandoPontos);
  }

  async function criarPedidoNoFirestore(status: string = 'pendente', paymentIntentId?: string) {
    const pedidosPorVendedor = new Map();
    cart.forEach((item) => {
      const vendedorId = item.userId;
      if (!vendedorId) return;
      if (!pedidosPorVendedor.has(vendedorId)) pedidosPorVendedor.set(vendedorId, []);
      pedidosPorVendedor.get(vendedorId).push(item);
    });

    if (pedidosPorVendedor.size === 0) {
      throw new Error('Nenhum vendedor identificado');
    }

    const pedidosCriados = [];
    const dataRetirada = calcularDataRetirada();
    const codigoNumerico = gerarCodigoNumerico();

    const creditosAtualizados = { ...creditosFidelidade };
    const gastosAtualizados = { ...gastosFidelidade };
    const metasAtualizadas = { ...(userData.metasFidelidade || {}) };

    for (const [vendedorId, itens] of pedidosPorVendedor) {
      const idUnico = `${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
      const subtotal = itens.reduce((sum: number, item: any) => sum + (item.preco || 0) * (item.quantidade || 0), 0);
      const descontoVendedor = usandoPontos ? Math.min(creditosAtualizados[vendedorId] || 0, subtotal) : 0;
      const descontoComboVendedor = Math.min(descontoComboPorVendedor[vendedorId] || 0, subtotal);
      const bonificacao = bonificacaoDe(vendedorId, configsVendedores);
      const incremento = creditoDoPedido(gastosAtualizados[vendedorId] || 0, subtotal, bonificacao);

      const pedido = {
        compradorId: auth.currentUser!.uid,
        compradorNome: userData.nome || auth.currentUser!.email?.split('@')[0],
        vendedorId,
        lanches: itens.map((item: any) => ({
          id: item.id,
          nome: item.nome,
          preco: item.preco,
          quantidade: item.quantidade,
          imagem: item.imagem,
          localRetirada: item.localRetirada || 'Não informado',
          tempoPreparo: item.tempoPreparo || null,
        })),
        subtotal,
        descontoPontos: descontoVendedor,
        descontoCombo: descontoComboVendedor,
        total: Math.max(0, subtotal - descontoVendedor - descontoComboVendedor),
        dataRetirada,
        metodoPagamento,
        pontosGanhos: incremento,
        status: status,
        qrCode: idUnico,
        codigoNumerico,
        paymentIntentId: paymentIntentId || null,
        avaliado: false,
        criadoEm: new Date(),
      };
      const docRef = await addDoc(collection(db, 'pedidos'), pedido);
      pedidosCriados.push({ ...pedido, id: docRef.id });

      const novoCredito = (creditosAtualizados[vendedorId] || 0) - descontoVendedor + incremento;
      creditosAtualizados[vendedorId] = novoCredito;

      // O gasto acumulado é o que cumpre a meta: ele nunca volta, mesmo quando o
      // cliente gasta o crédito. E a meta do vendedor fica guardada aqui para o
      // painel mostrar o progresso sem precisar ler o cadastro do vendedor.
      gastosAtualizados[vendedorId] = (gastosAtualizados[vendedorId] || 0) + subtotal;
      metasAtualizadas[vendedorId] = {
        reaisGasto: bonificacao.reaisGasto,
        reaisDesconto: bonificacao.reaisDesconto,
      };
    }

    const userRef = doc(db, 'usuarios', auth.currentUser!.uid);
    const updateData: any = {
      creditosFidelidade: creditosAtualizados,
      gastosFidelidade: gastosAtualizados,
      metasFidelidade: metasAtualizadas,
    };
    await updateDoc(userRef, updateData);

    return pedidosCriados;
  }

  async function pagarComPIX() {
    console.log('🔥 Botão PIX clicado');
    if (!auth.currentUser) {
      Alert.alert('Erro', 'Usuário não autenticado');
      return;
    }
    if (cart.length === 0) {
      Alert.alert('Erro', 'Carrinho vazio');
      return;
    }
    for (const item of cart) {
      if (item.userId && item.userId === auth.currentUser.uid) {
        Alert.alert('Erro', 'Seu pedido contém um lanche que você mesmo vende. Remova-o do carrinho.');
        return;
      }
    }

    setProcessandoPix(true);
    try {
      const pedidosCriados = await criarPedidoNoFirestore('aguardando_pagamento');
      const pedidoId = pedidosCriados[0].id;
      const totalValue = totalFinal;
      const itens = cart.map(i => ({ nome: i.nome, quantidade: i.quantidade, preco: i.preco }));
      const email = auth.currentUser.email;

      if (!email) {
        throw new Error('Email do usuário não encontrado para pagamento PIX');
      }

      const apiUrl = 'https://us-central1-appcaradasrapaduras.cloudfunctions.net/createPreference';
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ total: totalValue, itens, pedidoId, email }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Erro ${response.status}: ${errorText || 'Falha na comunicação'}`);
      }

      const data = await response.json();
      if (data.qrCode) {
        // O estoque já saiu do cardápio quando o item entrou no carrinho. Aqui
        // ele só passa a contar como janela de pagamento em vez de reserva.
        marcarComoPedido(pedidoId);

        navigation.navigate('ExibirQRCode', {
          qrCode: data.qrCode,
          qrCodeText: data.qrCodeText,
          pedidoId: pedidoId,
          // Um pedido por vendedor: a tela do QR precisa de todos para saber
          // quando o carrinho pode ser esvaziado.
          pedidoIds: pedidosCriados.map((p) => p.id),
        });
      } else {
        throw new Error('Resposta da API não contém QR Code');
      }
    } catch (error: any) {
      console.error('Erro no PIX:', error);
      Alert.alert('Erro', error.message || 'Não foi possível iniciar o pagamento PIX');
    } finally {
      setProcessandoPix(false);
    }
  }

  const metodosPagamento = [
    { id: 'pix', nome: '📱 PIX', descricao: 'Pague via QR Code PIX' },
  ];

  const dataRetiradaObj = calcularDataRetirada();

  return {
    cart,
    metodoPagamento,
    userData,
    usandoPontos,
    descontoDisponivel,
    processandoPix,
    formatarData,
    toggleUsarPontos,
    pagarComPIX,
    metodosPagamento,
    TOTAL: total,
    DESCONTO_PONTOS: descontoPontos,
    DESCONTO_COMBO: descontoComboTotal,
    TOTAL_COM_DESCONTO: totalComDesconto,
    TOTAL_FINAL: totalFinal,
    faltaParaMeta,
    dataRetiradaObj,
  };
}