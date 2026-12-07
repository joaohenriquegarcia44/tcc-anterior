import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import GraficoVendasBarras from '../components/GraficoBarras';
import RankingProdutos from '../components/RankingProdutos';
import FaixaSemana from '../components/FaixaSemana';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { colors, borderRadius, spacing, hitSize, shadows } from '../styles/theme';
import { useVendasLogic, formatarMoeda, PERIODOS } from '../hooks/useVendasLogic';
import { SEMANA, type Ticket } from '../services/analiseDemanda';

/**
 * Página de gráficos do vendedor: barras por dia + pizza de participação.
 * A curva de linha foi trocada porque não dava para ler venda concentrada em
 * poucos dias — a barra mostra o tamanho de cada dia direto no olho.
 */
const TOM_COR: Record<Ticket['tom'], string> = {
  positivo: colors.success,
  atencao: colors.warning,
  neutro: colors.primary,
};

export default function GraficoVendas({ navigation }: any) {
  const {
    carregando,
    atualizando,
    permitido,
    erro,
    dias,
    trocarPeriodo,
    atualizar,
    resumo,
    serie,
    topProdutos,
    analise,
    diasIncluidos,
    alternarDiaIncluido,
  } = useVendasLogic(navigation);
  const [diaSelecionado, setDiaSelecionado] = useState<number | null>(null);

  if (!permitido) {
    if (carregando) return <LoadingState mensagem="Validando acesso..." sub="Somente administradores" />;
    return null;
  }

  if (carregando) return <LoadingState mensagem="Carregando o gráfico..." sub="Vendas por dia" />;

  if (erro) {
    return (
      <SafeAreaView style={styles.tela} edges={['top']}>
        <View style={styles.erroWrapper}>
          <EmptyState icon="📡" titulo="Não foi possível carregar" descricao={erro}>
            <TouchableOpacity style={styles.tentarNovamente} onPress={atualizar} activeOpacity={0.85}>
              <Text style={styles.tentarNovamenteTexto}>Tentar novamente</Text>
            </TouchableOpacity>
          </EmptyState>
        </View>
      </SafeAreaView>
    );
  }

  const temDados = serie.some((p) => p.valor > 0);
  const diaInfo =
    diaSelecionado === null
      ? null
      : analise.dias.find((d) => d.dia === diaSelecionado) || null;

  return (
    <SafeAreaView style={styles.tela} edges={[]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={atualizar}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* Período em pílulas: mais simples e direto que o menu da tela de Vendas */}
        <View style={styles.pPeriodo}>
          {PERIODOS.map((p) => {
            const ativo = p.dias === dias;
            return (
              <TouchableOpacity
                key={p.dias}
                onPress={() => trocarPeriodo(p.dias)}
                activeOpacity={0.85}
                style={[styles.pilula, ativo && styles.pilulaAtiva]}
                accessibilityRole="button"
                accessibilityState={{ selected: ativo }}
              >
                <Text style={[styles.pilulaTexto, ativo && styles.pilulaTextoAtivo]}>
                  {p.dias} dias
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Tickets de insight: conclusão pronta em vez de gráfico para interpretar */}
        {analise.tickets.length > 0 && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardIcone}>
                <Text style={styles.cardIconeTexto}>💡</Text>
              </View>
              <Text style={styles.cardTitulo}>Insights de demanda</Text>
            </View>
            <Text style={styles.legenda}>
              Baseado nas últimas {Math.max(1, Math.round(analise.historicoDias / 7))} semanas de
              pedidos retirados.
            </Text>

            {analise.tickets.map((ticket) => (
              <View
                key={ticket.id}
                style={[styles.ticket, { borderLeftColor: TOM_COR[ticket.tom] }]}
              >
                <Text style={styles.ticketTitulo}>
                  {ticket.emoji} {ticket.titulo}
                </Text>
                <Text style={styles.ticketTexto}>{ticket.texto}</Text>
                {!!ticket.sugestao && (
                  <Text style={styles.ticketSugestao}>💡 {ticket.sugestao}</Text>
                )}
              </View>
            ))}
          </View>
        )}

        {/* Números do período */}
        <View style={styles.miniRow}>
          <View style={styles.miniCard}>
            <Text style={styles.miniLabel} numberOfLines={1}>
              Total no período
            </Text>
            <Text
              style={styles.miniValor}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {formatarMoeda(resumo.total)}
            </Text>
          </View>
          <View style={styles.miniCard}>
            <Text style={styles.miniLabel}>Média diária</Text>
            <Text style={styles.miniValor} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {formatarMoeda(resumo.media)}
            </Text>
          </View>
          <View style={styles.miniCard}>
            <Text style={styles.miniLabel}>Pedidos</Text>
            <Text style={styles.miniValor}>{resumo.pedidos}</Text>
          </View>
        </View>

        {/* Gráfico de barras por dia */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardIcone}>
              <Text style={styles.cardIconeTexto}>📊</Text>
            </View>
            <Text style={styles.cardTitulo}>Vendas por dia</Text>
          </View>

          {temDados ? (
            <>
              <GraficoVendasBarras dados={serie} altura={220} formatarValor={formatarMoeda} />
              <Text style={styles.dica}>Toque ou arraste sobre as barras para ver o valor do dia</Text>
            </>
          ) : (
            <View style={styles.vazio}>
              <Text style={styles.vazioEmoji}>📊</Text>
              <Text style={styles.vazioTitulo}>Nenhuma venda no período</Text>
              <Text style={styles.vazioTexto}>
                O gráfico aparece assim que houver pedidos retirados no período.
              </Text>
            </View>
          )}
        </View>

        {/* Faixa de dias: intensidade de demanda + ranking do dia escolhido */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardIcone}>
              <Text style={styles.cardIconeTexto}>📅</Text>
            </View>
            <Text style={styles.cardTitulo}>Dias da semana</Text>
          </View>

          <Text style={styles.filtroLegenda}>
            Toque nos dias para incluir ou excluir do cálculo.
          </Text>
          <View style={styles.filtroLinha}>
            {SEMANA.map((dia) => {
              const ativo = diasIncluidos.includes(dia.dia);
              return (
                <TouchableOpacity
                  key={dia.dia}
                  onPress={() => alternarDiaIncluido(dia.dia)}
                  activeOpacity={0.85}
                  style={[styles.filtroChip, ativo && styles.filtroChipAtivo]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ativo }}
                  accessibilityLabel={
                    ativo ? `Remover ${dia.nome} do cálculo` : `Incluir ${dia.nome} no cálculo`
                  }
                >
                  <Text style={[styles.filtroChipTexto, ativo && styles.filtroChipTextoAtivo]}>
                    {dia.curto}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <FaixaSemana
            dias={analise.dias}
            selecionado={diaSelecionado}
            onSelecionar={(dia) => setDiaSelecionado((atual) => (atual === dia ? null : dia))}
          />

          {diaInfo ? (
            diaInfo.incluido ? (
              <>
                <Text style={styles.diaTitulo}>
                  {diaInfo.nome} · média de {diaInfo.mediaItens.toFixed(1)} itens por dia
                </Text>
                <RankingProdutos
                  itens={diaInfo.produtos.slice(0, 5).map((p) => ({
                    id: p.id,
                    nome: p.nome,
                    valor: p.quantidade,
                    detalhe: `${Math.round(p.participacao * 100)}%`,
                  }))}
                  cor={colors.secondary}
                  vazio="Nenhum item vendido neste dia no período."
                />
              </>
            ) : (
              <Text style={styles.dica}>
                {diaInfo.nome} está fora do cálculo. Marque-o acima para incluir.
              </Text>
            )
          ) : (
            <Text style={styles.dica}>
              Toque em um dia para ver o que mais vende nele.
              {analise.poucosDados ? ' Há poucas semanas de histórico.' : ''}
            </Text>
          )}
        </View>

        {/* Ranking horizontal: substitui a pizza, mais legível com muitos itens */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardIcone}>
              <Text style={styles.cardIconeTexto}>🏆</Text>
            </View>
            <Text style={styles.cardTitulo}>Top lanches do período</Text>
          </View>

          <RankingProdutos
            itens={topProdutos.slice(0, 5).map((p) => ({
              id: p.id,
              nome: p.nome,
              valor: p.quantidade,
              detalhe: `${p.quantidade} un`,
            }))}
            vazio="Nenhum item vendido no período."
          />
          <Text style={styles.dica}>Quantidade vendida nos últimos {dias} dias</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },

  scroll: { padding: spacing.xl, gap: spacing.lg, paddingBottom: spacing.xxxl },

  pPeriodo: { flexDirection: 'row', gap: spacing.sm },
  pilula: {
    flex: 1,
    minHeight: hitSize.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pilulaAtiva: { backgroundColor: colors.primary, borderColor: colors.primary },
  pilulaTexto: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  pilulaTextoAtivo: { color: colors.white, fontWeight: '800' },

  miniRow: { flexDirection: 'row', gap: spacing.sm },
  miniCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: 3,
  },
  miniLabel: { color: colors.textLight, fontSize: 10, fontWeight: '700' },
  miniValor: { color: colors.text, fontSize: 15, fontWeight: '900' },

  card: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.xxl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.lg,
    ...shadows.medium,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardIcone: {
    width: 34,
    height: 34,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.glowSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIconeTexto: { fontSize: 16 },
  cardTitulo: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '800' },

  legenda: { color: colors.textLight, fontSize: 11, marginTop: -spacing.sm },

  filtroLegenda: { color: colors.textLight, fontSize: 11, marginTop: -spacing.sm },
  filtroLinha: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  filtroChip: {
    minWidth: 44,
    minHeight: hitSize.min,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  filtroChipAtivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  filtroChipTexto: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  filtroChipTextoAtivo: { color: colors.white, fontWeight: '800' },

  ticket: {
    borderLeftWidth: 3,
    backgroundColor: colors.surfaceAlt,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: 4,
  },
  ticketTitulo: { color: colors.text, fontSize: 13, fontWeight: '800' },
  ticketTexto: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  ticketSugestao: { color: colors.secondary, fontSize: 12, fontWeight: '700', lineHeight: 17 },

  diaTitulo: { color: colors.text, fontSize: 13, fontWeight: '800' },

  dica: { color: colors.textLight, fontSize: 11, textAlign: 'center', marginTop: -spacing.sm },

  vazio: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.sm },
  vazioEmoji: { fontSize: 34 },
  vazioTitulo: { color: colors.text, fontSize: 15, fontWeight: '800' },
  vazioTexto: { color: colors.textLight, fontSize: 12, textAlign: 'center' },

  erroWrapper: { flex: 1, justifyContent: 'center' },
  tentarNovamente: {
    marginTop: spacing.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.round,
    backgroundColor: colors.primary,
  },
  tentarNovamenteTexto: { color: colors.white, fontWeight: '800', fontSize: 14 },
});
