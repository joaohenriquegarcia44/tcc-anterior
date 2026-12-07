import React from "react";
import {
  View,
  Text,
  FlatList,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing, borderRadius, shadows, typography } from "../styles/theme";
import FoodImage from "../components/FoodImage";
import PrimaryButton from "../components/PrimaryButton";
import EmptyState from "../components/EmptyState";
import LoadingState from "../components/LoadingState";
import HeaderVendedor from "../components/HeaderVendedor";
import BottomNavigation from "../components/BottomNavigation";
import EstoqueAlerta from "../components/EstoqueAlerta";
import { ABAS_VENDEDOR } from "../navigation/tabs";
import { usePainelVendedorLogic } from "../hooks/usePainelVendedorLogic";

export default function PainelVendedor({ navigation }: any) {
  const {
    lanches,
    refreshing,
    error,
    loading,
    sections,
    buscarLanches,
    onRefresh,
    deletarLanche,
  } = usePainelVendedorLogic(navigation);

  const renderItem = ({ item }: any) => {
    const precoBase = Number(item.preco) || 0;
    const temPromocao = item.promocao === true;
    const temPrecoPromocional = temPromocao && Number(item.precoPromocional) > 0;
    const precoFinal = temPrecoPromocional ? Number(item.precoPromocional) : precoBase;
    const descontoPercentual =
      temPrecoPromocional && precoBase > 0
        ? Math.round(((precoBase - precoFinal) / precoBase) * 100)
        : 0;
    const temControleDeEstoque =
      item.quantidadeDisponivel !== undefined &&
      item.quantidadeDisponivel !== null &&
      Number.isFinite(Number(item.quantidadeDisponivel));
    const estoque = temControleDeEstoque ? Number(item.quantidadeDisponivel) : null;

    return (
    <View style={styles.card}>
      <FoodImage uri={item.imagem} style={styles.imagem} radius={0} fallbackIcon="🍔" />
      <View style={styles.cardContent}>
        <Text style={styles.nome} numberOfLines={1}>{item.nome}</Text>
        <View style={styles.priceRow}>
          {temPrecoPromocional && (
            <Text style={styles.precoAntigo}>R$ {precoBase.toFixed(2)}</Text>
          )}
          <Text style={styles.preco}>R$ {precoFinal.toFixed(2)}</Text>
          {temPromocao && (
            <View style={styles.promoTag}>
              <Text style={styles.promoTagText}>
                {descontoPercentual > 0 ? `-${descontoPercentual}%` : "OFF"}
              </Text>
            </View>
          )}
        </View>
        {estoque !== null && (
          <Text
            style={[
              styles.estoque,
              estoque <= 0 ? styles.estoqueZerado : estoque <= 2 ? styles.estoqueBaixo : null,
            ]}
          >
            {estoque <= 0 ? "Esgotado" : `Estoque: ${estoque}`}
          </Text>
        )}
        <View style={styles.botoes}>
          <TouchableOpacity
            style={styles.editar}
            onPress={() => navigation.navigate("EditarLanche", { lanche: item })}
            activeOpacity={0.85}
          >
            <Text style={styles.textoBotao}>Editar</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.excluir} onPress={() => deletarLanche(item.id)} activeOpacity={0.85}>
            <Text style={styles.textoBotao}>Excluir</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.safeArea}>
        <HeaderVendedor navigation={navigation} tela="Meus lanches" />
        <LoadingState mensagem="Verificando permissão..." sub="Só um instante" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.safeArea}>
        <HeaderVendedor navigation={navigation} tela="Meus lanches" />
        <EmptyState icon="⚠️" titulo="Erro ao carregar lanches" descricao={error} />
        <View style={styles.retryBox}>
          <PrimaryButton title="Tentar novamente" onPress={buscarLanches} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.safeArea}>
      <HeaderVendedor
        navigation={navigation}
        tela="Meus lanches"
        direita={{
          icone: "➕",
          rotulo: "Criar lanche",
          onPress: () => navigation.navigate("CriarLanche"),
        }}
      />

      <SafeAreaView style={styles.conteudo} edges={["left", "right", "bottom"]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          contentContainerStyle={styles.scroll}
        >
          {lanches.length === 0 ? (
            <EmptyState
              icon="🍔"
              titulo="Você ainda não tem lanches"
              descricao="Que tal criar seu primeiro lanche e começar a vender para os alunos do IFSul?"
            >
              <PrimaryButton
                title="Criar lanche"
                onPress={() => navigation.navigate("CriarLanche")}
                style={styles.emptyBotao}
              />
            </EmptyState>
          ) : (
            <>
              <EstoqueAlerta style={styles.alertaEstoque} />

              {sections.map((section) => (
                <View key={section.title} style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Text style={[styles.sectionTitle, { color: section.color }]}>{section.title}</Text>
                    <View style={[styles.sectionContador, { borderColor: section.color }]}>
                      <Text style={[styles.sectionContadorTexto, { color: section.color }]}>
                        {section.data.length}
                      </Text>
                    </View>
                  </View>

                  <FlatList
                    horizontal
                    data={section.data.slice(0, 5)}
                    keyExtractor={(item) => item.id}
                    renderItem={renderItem}
                    showsHorizontalScrollIndicator={false}
                    ItemSeparatorComponent={() => <View style={{ width: spacing.md }} />}
                  />
                </View>
              ))}

              <PrimaryButton
                title="+ Novo lanche"
                onPress={() => navigation.navigate("CriarLanche")}
                variant="secondary"
                style={styles.novoBotao}
              />
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* O painel não é uma aba: a barra serve só para sair daqui. */}
      <BottomNavigation
        abas={ABAS_VENDEDOR}
        ativa="PainelVendedor"
        onSelect={(key) => key !== "PainelVendedor" && navigation.navigate(key)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  conteudo: { flex: 1 },
  scroll: { padding: spacing.xl, paddingBottom: spacing.xxxl },

  section: { marginBottom: spacing.xxl },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  sectionTitle: { ...typography.h3, fontSize: 16, color: colors.white },
  sectionContador: {
    minWidth: 28,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: borderRadius.round,
    borderWidth: 1,
    alignItems: "center",
  },
  sectionContadorTexto: { fontSize: 12, fontWeight: "800", color: colors.white },

  alertaEstoque: { marginBottom: spacing.xl },

  estoque: { fontSize: 12, fontWeight: "700", color: colors.success },
  estoqueBaixo: { color: colors.warning },
  estoqueZerado: { color: colors.danger },

  card: {
    width: 158,
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadows.small,
  },
  imagem: { width: "100%", height: 100 },
  cardContent: { padding: spacing.md, gap: 6 },
  nome: { fontSize: 14, fontWeight: "700", color: colors.text },
  priceRow: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 6 },
  preco: { fontSize: 14, fontWeight: "800", color: colors.primaryText },
  precoAntigo: {
    fontSize: 11,
    color: colors.textLight,
    textDecorationLine: "line-through",
  },
  promoTag: {
    backgroundColor: "rgba(255,196,0,0.15)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: borderRadius.round,
  },
  promoTagText: { fontSize: 9, fontWeight: "800", color: colors.secondary },
  botoes: { flexDirection: "row", gap: 6, marginTop: 6 },
  editar: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 9,
    borderRadius: borderRadius.round,
    alignItems: "center",
    minHeight: 36,
  },
  excluir: {
    flex: 1,
    backgroundColor: "rgba(255,59,71,0.12)",
    borderWidth: 1,
    borderColor: colors.danger,
    paddingVertical: 9,
    borderRadius: borderRadius.round,
    alignItems: "center",
    minHeight: 36,
  },
  textoBotao: { color: colors.white, fontWeight: "700", fontSize: 12 },

  emptyBotao: { marginTop: spacing.lg, paddingHorizontal: spacing.xxxl },
  novoBotao: { marginTop: spacing.sm },

  retryBox: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl },
});
