import React from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFidelidadeLogic } from "../hooks/useFidelidadeLogic";
import { colors, spacing, borderRadius, shadows, typography } from "../styles/theme";
import LoyaltyCard from "../components/LoyaltyCard";
import LoadingState from "../components/LoadingState";

/**
 * Fidelidade em modo somente leitura.
 * O saldo exibido é o crédito em reais guardado em
 * `usuarios/{uid}.creditosFidelidade`; a meta é a que o vendedor definiu em
 * `usuarios/{vendedorId}.bonificacao`. O crédito só é liberado quando o gasto
 * acumulado fecha um bloco inteiro da meta.
 */
export default function Fidelidade() {
  const { credito, meta, loading, erro } = useFidelidadeLogic();

  if (loading) {
    return <LoadingState mensagem="Contando seu crédito..." sub="Quase lá" />;
  }

  const pct = meta ? Math.round(meta.fracao * 100) : 0;

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <LoyaltyCard credito={credito} meta={meta} />

        {erro && (
          <View style={styles.aviso}>
            <Text style={styles.avisoTexto}>⚠️ {erro}</Text>
          </View>
        )}

        {/* Sem compra ainda não existe progresso para mostrar — e nada de anunciar
            "meta não definida": o bloco só aparece a partir do primeiro pedido. */}
        {meta && (
          <View style={styles.cartao}>
            <Text style={styles.cartaoTitulo}>🎯 Sua meta</Text>

            <Text style={styles.metaRegra}>
              A cada <Text style={styles.metaDestaque}>R$ {meta.meta.toFixed(2)}</Text> em compras
              você ganha <Text style={styles.metaDestaque}>R$ {meta.premio.toFixed(2)}</Text> de
              crédito para usar no checkout.
            </Text>

            <View style={styles.progressoBarra}>
              <View style={[styles.progressoPreenchido, { width: `${pct}%` }]} />
            </View>

            <View style={styles.progressoLinha}>
              <Text style={styles.progressoValor}>
                R$ {meta.gasto.toFixed(2)} de R$ {meta.meta.toFixed(2)}
              </Text>
              <Text style={styles.progressoPercentual}>{pct}%</Text>
            </View>

            <Text style={styles.metaStatus}>
              {meta.liberado
                ? `Meta cumprida ${meta.blocos === 1 ? "uma vez" : `${meta.blocos} vezes`}: você já ganhou R$ ${meta.creditConquistado.toFixed(2)} em crédito.`
                : `Faltam R$ ${meta.falta.toFixed(2)} para completar a meta e liberar seu primeiro crédito.`}
            </Text>
          </View>
        )}

        <View style={styles.cartao}>
          <Text style={styles.cartaoTitulo}>Como funciona</Text>

          {[
            { icon: "🛒", titulo: "Você faz o pedido", texto: "Compre normalmente pelo app. A retirada é sempre no IF, sem taxa de entrega." },
            {
              icon: "🎯",
              titulo: "Você cumpre a meta",
              texto: meta
                ? `O vendedor define a meta: a cada R$ ${meta.meta.toFixed(2)} acumulados em compras, o prêmio é de R$ ${meta.premio.toFixed(2)}. O que sobra de um pedido vale para o próximo, então o bloqueio é só da meta, não da compra.`
                : "O vendedor marca o valor mínimo. É só ir comprando: o que sobra de um pedido vale para o próximo, e o crédito entra em reais quando o valor completo.",
            },
            {
              icon: "⭐",
              titulo: "Só com o bloco fechado",
              texto: "O crédito entra em reais depois que o valor acumulado cruza a meta. Parcial não vale.",
            },
            { icon: "🎁", titulo: "Você usa no checkout", texto: "Na tela de confirmação você aplica seu crédito como desconto direto no total." },
          ].map((item) => (
            <View key={item.titulo} style={styles.regra}>
              <View style={styles.regraIcone}>
                <Text style={styles.regraIconeTexto}>{item.icon}</Text>
              </View>
              <View style={styles.regraTextos}>
                <Text style={styles.regraTitulo}>{item.titulo}</Text>
                <Text style={styles.regraDescricao}>{item.texto}</Text>
              </View>
            </View>
          ))}
        </View>

        <Text style={styles.rodape}>
          O gasto que conta para a meta é o valor dos itens do pedido, e ele não volta quando você
          usa o crédito.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.xl, paddingBottom: spacing.xxxl, gap: spacing.lg },

  aviso: {
    padding: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: "rgba(255,59,71,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,59,71,0.35)",
  },
  avisoTexto: { color: colors.danger, fontSize: 12 },

  cartao: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    ...shadows.small,
  },
  cartaoTitulo: { ...typography.h3, marginBottom: spacing.lg },

  metaRegra: { color: colors.textSecondary, fontSize: 13, lineHeight: 20 },
  metaDestaque: { color: colors.secondary, fontWeight: "800" },
  progressoBarra: {
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surfaceAlt,
    marginTop: spacing.lg,
    overflow: "hidden",
  },
  progressoPreenchido: { height: "100%", backgroundColor: colors.secondary, borderRadius: 5 },
  progressoLinha: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.md,
  },
  progressoValor: { color: colors.text, fontSize: 14, fontWeight: "700" },
  progressoPercentual: { color: colors.secondary, fontSize: 14, fontWeight: "800" },
  metaStatus: { color: colors.textLight, fontSize: 12, lineHeight: 18, marginTop: spacing.md },

  regra: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.lg },
  regraIcone: {
    width: 42,
    height: 42,
    borderRadius: borderRadius.md,
    backgroundColor: colors.glowSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  regraIconeTexto: { fontSize: 20 },
  regraTextos: { flex: 1 },
  regraTitulo: { color: colors.text, fontSize: 15, fontWeight: "700" },
  regraDescricao: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 2 },

  rodape: { color: colors.textLight, fontSize: 11, textAlign: "center", lineHeight: 16 },
});
