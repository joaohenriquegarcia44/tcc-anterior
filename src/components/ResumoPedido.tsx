import React from 'react';
import { Text, StyleSheet, View } from 'react-native';
import FoodImage from './FoodImage';
import { colors, spacing, borderRadius } from '../styles/theme';
import type { ItemPedido, Pedido } from '../types/models';

/** `Number` perdoa campo ausente/vazio vindo de documentos antigos do Firestore. */
function moeda(valor: unknown) {
  return `R$ ${(Number(valor) || 0).toFixed(2)}`;
}

function totalDoItem(item: ItemPedido) {
  return (Number(item.preco) || 0) * (Number(item.quantidade) || 0);
}

/** Linha rótulo/valor do recibo; `destaque` pinta o valor em vermelho (desconto). */
function Linha({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <View style={styles.linha}>
      <Text style={styles.linhaRotulo}>{rotulo}</Text>
      <Text style={[styles.linhaValor, destaque && styles.linhaValorDestaque]}>{valor}</Text>
    </View>
  );
}

type Props = {
  pedido: Pedido;
};

/**
 * Recibo do pedido: a lista de itens comprados e o fechamento de valores.
 * Usado na aba "Meus pedidos" para o comprador conferir o que realmente levou.
 */
export default function ResumoPedido({ pedido }: Props) {
  const itens = Array.isArray(pedido.lanches) ? pedido.lanches : [];
  const descontoPontos = Number(pedido.descontoPontos) || 0;
  const descontoCombo = Number(pedido.descontoCombo) || 0;
  const somaItens = itens.reduce((acc, item) => acc + totalDoItem(item), 0);
  const subtotal = Number(pedido.subtotal) || somaItens;

  return (
    <View style={styles.container}>
      <Text style={styles.titulo}>Itens do pedido</Text>

      {itens.length === 0 ? (
        <Text style={styles.vazio}>Nenhum item registrado neste pedido.</Text>
      ) : (
        itens.map((item, indice) => (
          <View key={`${item.id}-${indice}`} style={styles.item}>
            <FoodImage
              uri={item.imagem}
              style={styles.itemThumb}
              radius={borderRadius.md}
              fallbackIcon="🍔"
            />

            <View style={styles.itemInfo}>
              <Text style={styles.itemNome} numberOfLines={2}>
                {item.nome}
              </Text>
              <Text style={styles.itemDetalhe}>
                {Number(item.quantidade) || 0} x {moeda(item.preco)}
              </Text>
              {!!item.localRetirada && item.localRetirada !== 'Não informado' && (
                <Text style={styles.itemLocal}>📍 {item.localRetirada}</Text>
              )}
            </View>

            <Text style={styles.itemTotal}>{moeda(totalDoItem(item))}</Text>
          </View>
        ))
      )}

      <View style={styles.divisor} />

      <Linha rotulo="Subtotal" valor={moeda(subtotal)} />
      {descontoPontos > 0 && (
        <Linha rotulo="Crédito de fidelidade" valor={`- ${moeda(descontoPontos)}`} destaque />
      )}
      {descontoCombo > 0 && (
        <Linha rotulo="Desconto combo" valor={`- ${moeda(descontoCombo)}`} destaque />
      )}

      <View style={styles.totalLinha}>
        <Text style={styles.totalRotulo}>Total do pedido</Text>
        <Text style={styles.totalValor}>{moeda(pedido.total)}</Text>
      </View>

      {!!pedido.pontosGanhos && (
        <Text style={styles.pontos}>
          ⭐ Você ganhou {moeda(pedido.pontosGanhos)} de crédito de fidelidade
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  titulo: { color: colors.text, fontSize: 15, fontWeight: '800' },
  vazio: { color: colors.textLight, fontSize: 12 },

  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  itemThumb: { width: 56, height: 56 },
  itemInfo: { flex: 1, gap: 2 },
  itemNome: { color: colors.text, fontSize: 14, fontWeight: '700', lineHeight: 19 },
  itemDetalhe: { color: colors.textLight, fontSize: 12 },
  itemLocal: { color: colors.textLight, fontSize: 11 },
  itemTotal: { color: colors.text, fontSize: 14, fontWeight: '800' },

  divisor: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },

  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  linhaRotulo: { color: colors.textSecondary, fontSize: 13 },
  linhaValor: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  linhaValorDestaque: { color: colors.success },

  totalLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  totalRotulo: { color: colors.text, fontSize: 15, fontWeight: '800' },
  totalValor: { color: colors.primary, fontSize: 22, fontWeight: '900' },

  pontos: { color: colors.secondary, fontSize: 11, fontWeight: '700', textAlign: 'center' },
});