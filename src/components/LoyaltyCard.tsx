import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, borderRadius, spacing, typography } from '../styles/theme';
import type { MetaFidelidade } from '../services/fidelidade';

type Props = {
  /**
   * Crédito de fidelidade em reais, somando os saldos de todos os vendedores
   * (`usuarios/{uid}.creditosFidelidade`). É a única unidade que o app guarda.
   */
  credito: number;
  /** Meta do vendedor e quanto já foi gasto; sem isso o card mostra só o saldo. */
  meta?: MetaFidelidade | null;
  onPress?: () => void;
};

/** Cartão do programa de fidelidade com a barra de progresso rumo à meta. */
export default function LoyaltyCard({ credito, meta, onPress }: Props) {
  const fracao = meta ? meta.fracao : 0;
  const pct = Math.round(fracao * 100);
  const cheias = Math.round(fracao * 10);

  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} disabled={!onPress}>
      <LinearGradient
        colors={['#2A0B0E', '#140506', '#0A0A0A']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.container}
      >
        <View style={styles.brilho} pointerEvents="none" />

        <View style={styles.topo}>
          <View style={styles.topoTextos}>
            <Text style={styles.kicker}>PROGRAMA DE FIDELIDADE</Text>
            <Text style={styles.pontosValor}>R$ {(credito || 0).toFixed(2)}</Text>
            <Text style={styles.pontosRotulo}>de crédito disponível</Text>
          </View>
          <Text style={styles.coroa}>{meta?.liberado ? '👑' : '🔒'}</Text>
        </View>

        <View style={styles.barra}>
          {Array.from({ length: 10 }).map((_, i) => (
            <View key={i} style={[styles.celula, i < cheias && styles.celulaCheia]} />
          ))}
        </View>

        <View style={styles.progressoTexto}>
          <Text style={styles.progressoNum}>{pct}%</Text>
          <Text style={styles.progressoRotulo}>
            {meta
              ? `Faltam R$ ${meta.falta.toFixed(2)} para ganhar R$ ${meta.premio.toFixed(2)}`
              : 'Faça um pedido para começar a cumprir a meta'}
          </Text>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: borderRadius.xxl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    overflow: 'hidden',
  },
  brilho: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: colors.glow,
    opacity: 0.35,
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  topoTextos: { flexShrink: 1 },
  kicker: {
    color: colors.secondary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  pontosValor: {
    ...typography.h1,
    fontSize: 40,
    lineHeight: 46,
    marginTop: 4,
  },
  pontosRotulo: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  coroa: {
    fontSize: 30,
  },
  barra: {
    flexDirection: 'row',
    gap: 4,
    marginTop: spacing.xl,
  },
  celula: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.surfaceAlt,
  },
  celulaCheia: {
    backgroundColor: colors.secondary,
  },
  progressoTexto: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    gap: spacing.md,
  },
  progressoNum: {
    color: colors.secondary,
    fontSize: 13,
    fontWeight: '800',
  },
  progressoRotulo: {
    color: colors.textLight,
    fontSize: 11,
    flex: 1,
    textAlign: 'right',
  },
});
