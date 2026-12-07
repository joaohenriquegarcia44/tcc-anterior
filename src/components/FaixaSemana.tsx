import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, borderRadius, spacing, hitSize } from '../styles/theme';
import type { ResumoDiaSemana } from '../services/analiseDemanda';

type Props = {
  dias: ResumoDiaSemana[];
  selecionado: number | null;
  onSelecionar: (dia: number) => void;
};

/** Cor do quadradinho: quanto mais forte a média, mais intenso o vermelho. */
function corDoDia(intensidade: number): string {
  const opacidade = 0.12 + Math.min(1, Math.max(0, intensidade)) * 0.88;
  return `rgba(255, 30, 45, ${opacidade.toFixed(2)})`;
}

/**
 * Faixa de segunda a domingo com a intensidade de cada dia. Cada quadradinho
 * mostra a média de itens/dia e é tocável: o pai abre o ranking daquele dia.
 */
export default function FaixaSemana({ dias, selecionado, onSelecionar }: Props) {
  return (
    <View style={styles.linha}>
      {dias.map((dia) => {
        const ativo = dia.dia === selecionado;
        const semDados = !dia.incluido || dia.mediaItens <= 0;
        return (
          <TouchableOpacity
            key={dia.dia}
            activeOpacity={0.85}
            onPress={() => onSelecionar(dia.dia)}
            style={[
              styles.dia,
              { backgroundColor: semDados ? colors.surfaceAlt : corDoDia(dia.intensidade) },
              !dia.incluido && styles.excluido,
              ativo && styles.ativo,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: ativo }}
            accessibilityLabel={
              dia.incluido
                ? `${dia.nome}: média de ${dia.mediaItens.toFixed(1)} itens por dia`
                : `${dia.nome}: fora do cálculo`
            }
          >
            <Text style={[styles.nome, ativo && styles.nomeAtivo]}>{dia.curto}</Text>
            <Text style={[styles.valor, ativo && styles.valorAtivo]}>
              {semDados ? '—' : Math.round(dia.mediaItens)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', gap: spacing.xs },
  dia: {
    flex: 1,
    minHeight: hitSize.min,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  ativo: { borderColor: colors.secondary, borderWidth: 2 },
  excluido: { opacity: 0.45 },
  nome: { color: colors.textSecondary, fontSize: 10, fontWeight: '700' },
  nomeAtivo: { color: colors.white },
  valor: { color: colors.text, fontSize: 13, fontWeight: '900' },
  valorAtivo: { color: colors.white },
});
