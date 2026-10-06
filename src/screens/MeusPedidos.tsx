import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Alert,
  RefreshControl,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import QRCode from "react-native-qrcode-svg";
import { db, auth } from "../database/database";
import BottomNavigation from "../components/BottomNavigation";
import OrderStatus, { ETAPAS_PADRAO } from "../components/OrderStatus";
import PrimaryButton from "../components/PrimaryButton";
import EmptyState from "../components/EmptyState";
import DraggableSheet from "../components/DraggableSheet";
import ResumoPedido from "../components/ResumoPedido";
import { colors, spacing, borderRadius, shadows, typography } from "../styles/theme";
import { abasDoApp } from "../navigation/tabs";
import { useEhVendedor } from "../hooks/useEhVendedor";
import { useEtapaPedido } from "../hooks/useEtapaPedido";
import { deveAparecerEmMeusPedidos, ehPedidoConcluido } from "../services/statusPedido";
import type { Pedido } from "../types/models";

/** Pedidos já retirados que o comprador ainda não avaliou (não estão mais na lista). */
function pendentesDeAvaliacao(pedidos: Pedido[]) {
  return pedidos
    .filter((p) => ehPedidoConcluido(p.status) && !p.avaliado)
    .sort((a, b) => marcaDeTempo(b.retiradoEm) - marcaDeTempo(a.retiradoEm));
}

function marcaDeTempo(marca: any): number {
  if (!marca) return 0;
  const data = marca?.toDate ? marca.toDate() : new Date(marca);
  return Number.isNaN(data.getTime()) ? 0 : data.getTime();
}

export default function MeusPedidos({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const ehVendedor = useEhVendedor();
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [pedidoSelecionado, setPedidoSelecionado] = useState<Pedido | null>(null);

  const andamento = useEtapaPedido(pedidoSelecionado);
  /** Os titulos das etapas sao fixos; so a descricao do preparo muda com o relogio. */
  const etapas = useMemo(
    () =>
      ETAPAS_PADRAO.map((etapa) =>
        etapa.key === "preparando"
          ? { ...etapa, descricao: andamento.descricaoPreparando }
          : etapa.key === "pronto"
            ? { ...etapa, descricao: andamento.descricaoPronto }
            : etapa
      ),
    [andamento]
  );

  /**
   * Ouvinte em tempo real: o status muda quando o vendedor lê o QR Code e o
   * pedido sai da lista na hora. Como a lista é só a fila do que ainda vai ser
   * retirado, o que já saiu continua visível no card de avaliações pendentes.
   */
  function ouvirPedidos() {
    if (!auth.currentUser) return () => {};
    const q = query(
      collection(db, "pedidos"),
      where("compradorId", "==", auth.currentUser.uid),
      where("status", "not-in", ["aguardando_pagamento"])
    );
    return onSnapshot(
      q,
      (snapshot) => setPedidos(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Pedido)),
      (error) => {
        console.log(error);
        Alert.alert("Erro", "Não foi possível carregar seus pedidos");
      }
    );
  }

  useEffect(() => ouvirPedidos(), []);

  /** Pedido entregue sai da aba: a retirada é o que encerra a lista. */
  const pedidosVisiveis = useMemo(() => pedidos.filter(deveAparecerEmMeusPedidos), [pedidos]);
  const avaliacoesPendentes = useMemo(() => pendentesDeAvaliacao(pedidos), [pedidos]);

  const onRefresh = () => {
    // A lista se atualiza sozinha; o gesto serve como confirmação visual.
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  };

  function formatarData(data: any) {
    if (!data) return "Data não informada";
    if (data.toDate) return data.toDate().toLocaleDateString("pt-BR");
    return new Date(data).toLocaleDateString("pt-BR");
  }

  function getStatusText(status: string) {
    switch (status) {
      case "pendente": return "⏳ Aguardando retirada";
      case "pago": return "💳 Pagamento confirmado";
      case "homologada": return "📦 Pronto para retirada";
      case "retirado": return "🎉 Retirado";
      case "finalizado": return "🎉 Retirado";
      case "cancelado": return "❌ Cancelado";
      default: return status;
    }
  }

  function getStatusColor(status: string) {
    switch (status) {
      case "pendente": return colors.warning;
      case "pago": return colors.info;
      case "homologada": return colors.success;
      case "retirado": return colors.success;
      case "finalizado": return colors.success;
      case "cancelado": return colors.danger;
      default: return colors.textLight;
    }
  }

  function abrirDetalhes(pedido: Pedido) {
    setPedidoSelecionado(pedido);
  }

  function fecharModal() {
    setPedidoSelecionado(null);
  }

  /** "X, Y e mais 1": identifica o pedido sem precisar abrir a folha. */
  function resumoNomes(itens: Pedido["lanches"]) {
    const nomes = (itens || []).map((lanche) => lanche?.nome).filter(Boolean);
    if (nomes.length === 0) return "";
    if (nomes.length === 1) return nomes[0];
    if (nomes.length === 2) return `${nomes[0]} e ${nomes[1]}`;
    return `${nomes[0]}, ${nomes[1]} e mais ${nomes.length - 2}`;
  }

  function renderPedido({ item }: any) {
    // Card só de leitura: a lista é a fila do que ainda vai ser retirado e o
    // comprador não exclui pedido por aqui — depois da retirada ele some da lista.
    const itens = Array.isArray(item.lanches) ? item.lanches : [];
    const resumo = resumoNomes(itens);

    return (
      <TouchableOpacity style={styles.card} onPress={() => abrirDetalhes(item)} activeOpacity={0.85}>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderTexto}>
            <Text style={styles.pedidoId}>#{item.id.slice(-6).toUpperCase()}</Text>
            <Text style={styles.data}>{formatarData(item.criadoEm)}</Text>
          </View>
          <View style={[styles.statusPill, { borderColor: getStatusColor(item.status) }]}>
            <Text style={[styles.statusTexto, { color: getStatusColor(item.status) }]}>
              {getStatusText(item.status)}
            </Text>
          </View>
        </View>

        {!!resumo && (
          <Text style={styles.resumoItens} numberOfLines={1}>
            {itens.length} {itens.length === 1 ? "item" : "itens"} • {resumo}
          </Text>
        )}

        <View style={styles.cardRodape}>
          <Text style={styles.total}>R$ {Number(item.total || 0).toFixed(2)}</Text>
          <Text style={styles.dica}>Toque para ver o pedido →</Text>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={pedidosVisiveis}
        keyExtractor={(item) => item.id}
        renderItem={renderPedido}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View>
            <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
              <Text style={styles.headerTitulo}>Meus pedidos</Text>
              <Text style={styles.headerSubtitulo}>Acompanhe a retirada dos seus lanches</Text>
            </View>

            {/* Retirado = saiu da lista. O card é a única forma de avaliar depois. */}
            {avaliacoesPendentes.length > 0 && (
              <View style={styles.pendenciasCard}>
                <Text style={styles.pendenciasTitulo}>⭐ Avaliações pendentes</Text>
                <Text style={styles.pendenciasSubtitulo}>
                  Seu pedido já foi retirado. Avalie para ajudar o vendedor.
                </Text>

                {avaliacoesPendentes.map((pedido) => (
                  <View key={pedido.id} style={styles.pendenciaItem}>
                    <View style={styles.pendenciaInfo}>
                      <Text style={styles.pendenciaId}>#{pedido.id.slice(-6).toUpperCase()}</Text>
                      <Text style={styles.pendenciaData}>{formatarData(pedido.retiradoEm ?? pedido.criadoEm)}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.pendenciaBotao}
                      onPress={() => navigation.navigate("AvaliarPedido", { pedido })}
                    >
                      <Text style={styles.pendenciaBotaoTexto}>Avaliar</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>
        }
        contentContainerStyle={styles.lista}
        ListEmptyComponent={
          <EmptyState
            icon="📋"
            titulo="Nenhum pedido por aqui"
            descricao="Seus pedidos ficam aqui até a retirada. Depois de resgatar no balcão, eles saem da lista."
          />
        }
      />

      <BottomNavigation
        abas={abasDoApp(ehVendedor)}
        ativa="MeusPedidos"
        onSelect={(key) => navigation.navigate(key)}
      />

      <DraggableSheet
        visivel={!!pedidoSelecionado}
        onFechar={fecharModal}
        cabecalho={
          !!pedidoSelecionado && (
            <View style={styles.modalCabecalho}>
              <Text style={styles.modalTitulo}>
                Pedido #{pedidoSelecionado.id.slice(-6).toUpperCase()}
              </Text>
              <Text style={styles.modalSubtitulo}>
                {formatarData(pedidoSelecionado.criadoEm)}
              </Text>
            </View>
          )
        }
      >
        {!!pedidoSelecionado && (
          <ScrollView style={styles.modalRolagem} showsVerticalScrollIndicator={false}>
            <OrderStatus
              etapas={etapas}
              atual={andamento.indice}
              cancelado={pedidoSelecionado.status === "cancelado"}
            />

            <ResumoPedido pedido={pedidoSelecionado} />

            <View style={styles.qrCartao}>
              <Text style={styles.qrTitulo}>Retirada no IF</Text>
              <View style={styles.qrCaixa}>
                <QRCode
                  value={JSON.stringify({
                    pedidoId: pedidoSelecionado.id,
                    codigo: pedidoSelecionado.qrCode,
                    vendedorId: pedidoSelecionado.vendedorId,
                  })}
                  size={180}
                  backgroundColor="#FFFFFF"
                  color="#050505"
                />
              </View>
              <Text style={styles.codigoNumerico}>
                Código de retirada: {pedidoSelecionado.codigoNumerico ?? "—"}
              </Text>
              <Text style={styles.qrAjuda}>Mostre este código para retirar seu pedido.</Text>
            </View>

            <View style={styles.modalRodape}>
              <PrimaryButton title="Fechar" onPress={fecharModal} variant="secondary" />
            </View>
          </ScrollView>
        )}
      </DraggableSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  lista: { paddingBottom: spacing.xxl },

  header: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
  headerTitulo: { ...typography.h1 },
  headerSubtitulo: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },

  card: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    ...shadows.small,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  pedidoId: { color: colors.text, fontSize: 16, fontWeight: "800", letterSpacing: 0.5 },
  data: { color: colors.textLight, fontSize: 12, marginTop: 2 },
  cardHeaderTexto: { flexShrink: 1, paddingRight: spacing.sm },
  resumoItens: { color: colors.textSecondary, fontSize: 12, marginTop: spacing.sm },
  statusPill: {
    borderWidth: 1,
    borderRadius: borderRadius.round,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusTexto: { fontSize: 11, fontWeight: "700" },

  cardRodape: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  total: { color: colors.primary, fontSize: 19, fontWeight: "900" },
  dica: { color: colors.textLight, fontSize: 11 },

  pendenciasCard: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    ...shadows.small,
  },
  pendenciasTitulo: { color: colors.text, fontSize: 15, fontWeight: "800" },
  pendenciasSubtitulo: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  pendenciaItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pendenciaInfo: { flexShrink: 1 },
  pendenciaId: { color: colors.text, fontSize: 14, fontWeight: "800", letterSpacing: 0.5 },
  pendenciaData: { color: colors.textLight, fontSize: 11, marginTop: 2 },
  pendenciaBotao: {
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.round,
    alignItems: "center",
    minHeight: 40,
    justifyContent: "center",
  },
  pendenciaBotaoTexto: { color: colors.white, fontWeight: "800", fontSize: 13 },

  modalCabecalho: { marginBottom: spacing.xs },
  modalTitulo: { ...typography.h2 },
  modalSubtitulo: { color: colors.textLight, fontSize: 12, marginTop: 2 },
  modalRolagem: { flexShrink: 1 },

  qrCartao: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: "center",
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  qrTitulo: { color: colors.text, fontSize: 15, fontWeight: "800" },
  qrCaixa: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginVertical: spacing.sm,
  },
  codigoNumerico: { color: colors.primary, fontSize: 14, fontWeight: "800" },
  qrAjuda: { color: colors.textLight, fontSize: 11, textAlign: "center" },

  modalRodape: { marginTop: spacing.xl },
});
