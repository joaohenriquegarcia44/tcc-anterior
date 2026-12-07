import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, borderRadius, spacing } from '../styles/theme';

const MEDALHAS = ['🥇', '🥈', '🥉'];

export type ItemRankingBarra = {
  id: string;
  nome: string;
  valor: number;
  /** Texto à direita (ex.: "12 un · 34%"). Sem ele, mostra o valor cru. */
  detalhe?: string;
};

type Props = {
  itens: ItemRankingBarra[];
  cor?: string;
  vazio?: string;
};

/**
 * Ranking horizontal de itens. Substitui a pizza: cada linha tem uma barra
 * proporcional ao maior valor, então dá para comparar 6+ itens de relance.
 */
export default function RankingProdutos({ itens, cor = colors.primary, vazio }: Props) {
  if (!itens.length) {
    return (
      <View style={styles.vazio}>
        <Text style={styles.vazioTexto}>{vazio || 'Nenhum item vendido ainda.'}</Text>
      </View>
    );
  }

  const maior = Math.max(...itens.map((i) => i.valor), 1);

  return (
    <View style={styles.lista}>
      {itens.map((item, indice) => {
        const proporcao = Math.max(0.04, item.valor / maior);
        return (
          <View key={item.id} style={styles.linha}>
            <View style={styles.cabecalho}>
              <Text style={styles.posicao}>{MEDALHAS[indice] || `${indice + 1}º`}</Text>
              <Text style={styles.nome} numberOfLines={1}>
                {item.nome}
              </Text>
              <Text style={styles.valor}>{item.detalhe ?? item.valor}</Text>
            </View>
            <View style={styles.trilho}>
              <View
                style={[
                  styles.preenchimento,
                  {
                    width: `${Math.round(proporcao * 100)}%` as `${number}%`,
                    backgroundColor: cor,
                  },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  lista: { gap: spacing.md },
  linha: { gap: 6 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  posicao: { width: 22, color: colors.textLight, fontSize: 12, fontWeight: '900' },
  nome: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '700' },
  valor: { color: colors.textSecondary, fontSize: 12, fontWeight: '800' },
  trilho: {
    height: 8,
    marginLeft: 30,
    borderRadius: borderRadius.round,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  preenchimento: { height: '100%', borderRadius: borderRadius.round },
  vazio: { alignItems: 'center', paddingVertical: spacing.xl },
  vazioTexto: { color: colors.textLight, fontSize: 12, textAlign: 'center' },
});
