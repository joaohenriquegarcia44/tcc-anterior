import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, LayoutChangeEvent } from 'react-native';
import Svg, { G, Line, Rect, Text as TextoSvg } from 'react-native-svg';
import { colors, borderRadius, spacing } from '../styles/theme';

type Ponto = { label: string; valor: number };

type Props = {
  dados: Ponto[];
  altura?: number;
  formatarValor?: (valor: number) => string;
};

const MARGEM_ESQUERDO = 46;
const MARGEM_DIREITA = 8;
const MARGEM_TOPO = 18;
const MARGEM_INFERIOR = 24;

const LARGURA_TOOLTIP = 108;
const ALTURA_TOOLTIP = 46;

/** Arredonda o topo do eixo Y para um número "redondo" com ~4 divisões. */
function escalaBonita(max: number) {
  if (!isFinite(max) || max <= 0) return { topo: 100, passo: 100 / 4 };

  const alvo = max / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(alvo)));
  const norm = alvo / magnitude;
  const multiplicador = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;

  const passo = multiplicador * magnitude;
  return { topo: Math.ceil(max / passo) * passo, passo };
}

/** Rótulo curto para caber na margem: R$ 0 · R$ 500 · R$ 12,5k. */
function rotuloEixo(valor: number) {
  if (valor >= 10000) {
    const mil = valor / 1000;
    return `R$ ${mil >= 100 ? Math.round(mil) : mil.toFixed(1).replace('.', ',')}k`;
  }
  return `R$ ${Math.round(valor).toLocaleString('pt-BR')}`;
}

/**
 * Gráfico de barras: uma barra por dia, do mais antigo para o mais recente.
 *
 * Substitui a curva de linha porque com venda concentrada em poucos dias a linha
 * ficava ilegível — a barra mostra a altura de cada dia direto no olho.
 */
export default function GraficoBarras({ dados, altura = 210, formatarValor }: Props) {
  const [largura, setLargura] = useState(0);
  const [indice, setIndice] = useState<number | null>(null);

  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fade, {
      toValue: indice === null ? 0 : 1,
      duration: 140,
      useNativeDriver: true,
    }).start();
  }, [indice, fade]);

  const geometria = useMemo(() => {
    const maxValor = Math.max(...dados.map((d) => d.valor), 0);
    const { topo, passo } = escalaBonita(maxValor);

    const larguraPlot = Math.max(0, largura - MARGEM_ESQUERDO - MARGEM_DIREITA);
    const alturaPlot = Math.max(0, altura - MARGEM_TOPO - MARGEM_INFERIOR);
    const passoX = dados.length > 0 ? larguraPlot / dados.length : 0;

    // Barra fina em período longo: 90 dias não podem virar 90 fatias grudadas.
    const larguraBarra = Math.max(3, Math.min(passoX * 0.62, 22));
    const base = MARGEM_TOPO + alturaPlot;
    const py = (valor: number) => (topo > 0 ? base - (valor / topo) * alturaPlot : base);

    const barras = dados.map((ponto, i) => {
      const alturaBarra = ponto.valor > 0 ? Math.max(3, py(0) - py(ponto.valor)) : 0;
      return {
        i,
        x: MARGEM_ESQUERDO + i * passoX + (passoX - larguraBarra) / 2,
        y: base - alturaBarra,
        largura: larguraBarra,
        altura: alturaBarra,
        valor: ponto.valor,
      };
    });

    const grade: { y: number; valor: number }[] = [];
    for (let v = 0; v <= topo + 0.001; v += passo) {
      grade.push({ y: py(v), valor: v });
    }

    return { barras, grade, base, passoX, larguraPlot, topo };
  }, [dados, largura, altura]);

  function selecionarEm(x: number) {
    if (geometria.passoX <= 0) return;
    const bruto = Math.floor((x - MARGEM_ESQUERDO) / geometria.passoX);
    setIndice(Math.max(0, Math.min(dados.length - 1, bruto)));
  }

  function aoMedir(e: LayoutChangeEvent) {
    const nova = e.nativeEvent.layout.width;
    if (nova > 0 && Math.abs(nova - largura) > 1) setLargura(nova);
  }

  // Com 30+ dias, rotular toda barra vira um borrão: no máximo 7 datas.
  const rotulosX = useMemo(() => {
    const total = dados.length;
    if (total === 0) return [];
    const quantos = Math.min(7, total);
    return Array.from({ length: quantos }, (_, i) => Math.round((i * (total - 1)) / (quantos - 1 || 1)));
  }, [dados]);

  const selecionada = indice !== null ? geometria.barras[indice] : null;
  const textoValor = (valor: number) => (formatarValor ? formatarValor(valor) : rotuloEixo(valor));

  return (
    <View
      style={styles.container}
      onLayout={aoMedir}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => selecionarEm(e.nativeEvent.locationX)}
      onResponderMove={(e) => selecionarEm(e.nativeEvent.locationX)}
    >
      {largura > 0 && (
        <Svg width={largura} height={altura}>
          {/* Grade + eixo Y */}
          {geometria.grade.map((linha) => (
            <G key={`grade-${linha.valor}`}>
              <Line
                x1={MARGEM_ESQUERDO}
                y1={linha.y}
                x2={largura - MARGEM_DIREITA}
                y2={linha.y}
                stroke={colors.border}
                strokeWidth={1}
              />
              <TextoSvg
                x={MARGEM_ESQUERDO - 8}
                y={linha.y + 3}
                fill={colors.textLight}
                fontSize={9}
                textAnchor="end"
              >
                {rotuloEixo(linha.valor)}
              </TextoSvg>
            </G>
          ))}

          {/* Barras */}
          {geometria.barras.map((barra) => {
            const ativo = barra.i === indice;
            return (
              <Rect
                key={`barra-${barra.i}`}
                x={barra.x}
                y={barra.y}
                width={barra.largura}
                height={barra.altura}
                rx={Math.min(barra.largura / 2, 4)}
                fill={ativo ? colors.secondary : colors.primary}
                opacity={barra.altura > 0 ? (ativo ? 1 : 0.85) : 0}
              />
            );
          })}

          {/* Datas (no máximo 7) */}
          {rotulosX.map((i, ordem) => {
            const barra = geometria.barras[i];
            if (!barra) return null;
            const ancoragem = ordem === 0 ? 'start' : ordem === rotulosX.length - 1 ? 'end' : 'middle';
            return (
              <TextoSvg
                key={`x-${i}`}
                x={barra.x + barra.largura / 2}
                y={altura - 7}
                fill={colors.textLight}
                fontSize={9}
                textAnchor={ancoragem as 'start' | 'end' | 'middle'}
              >
                {dados[i]?.label}
              </TextoSvg>
            );
          })}
        </Svg>
      )}

      {selecionada && indice !== null && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tooltip,
            {
              opacity: fade,
              left: Math.max(
                0,
                Math.min(
                  largura - LARGURA_TOOLTIP,
                  selecionada.x + selecionada.largura / 2 - LARGURA_TOOLTIP / 2
                )
              ),
              top: Math.max(0, selecionada.y - ALTURA_TOOLTIP - 10),
            },
          ]}
        >
          <Text style={styles.tooltipData}>{dados[indice]?.label}</Text>
          <Text style={styles.tooltipValor}>{textoValor(selecionada.valor)}</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%' },
  tooltip: {
    position: 'absolute',
    width: LARGURA_TOOLTIP,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: '#0D0B0C',
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 8,
  },
  tooltipData: { color: colors.textLight, fontSize: 10, fontWeight: '700' },
  tooltipValor: { color: colors.text, fontSize: 13, fontWeight: '900', marginTop: 2 },
});