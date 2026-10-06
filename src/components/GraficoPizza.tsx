import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { colors, spacing, borderRadius } from '../styles/theme';

export type Fatia = {
  id: string;
  rotulo: string;
  valor: number;
  /** Texto do valor na legenda (ex.: "12 un · R$ 84,00"). */
  detalhe?: string;
};

/** Paleta da pizza: vermelho, dourado e variações, para diferenciar as fatias. */
const PALETA = ['#FF1E2D', '#FFC400', '#FF5A63', '#5DADE2', '#A78BFA', '#3DD68C', '#E0A800'];

type Props = {
  fatias: Fatia[];
  /** Texto no miolo da rosca. */
  centroTitulo?: string;
  centroSub?: string;
  formatarValor?: (valor: number) => string;
  maximoLegenda?: number;
};

const ESPESSURA = 30;
const ESPACO_GRAU = 1.6;

function polar(cx: number, cy: number, raio: number, grau: number) {
  const rad = (grau * Math.PI) / 180;
  return { x: cx + raio * Math.cos(rad), y: cy + raio * Math.sin(rad) };
}

/** Anel de uma fatia: arco externo + arco interno de volta. */
function caminhoFatia(
  cx: number,
  cy: number,
  rExterno: number,
  rInterno: number,
  inicio: number,
  fim: number
) {
  const grande = fim - inicio > 180 ? 1 : 0;
  const p0 = polar(cx, cy, rExterno, inicio);
  const p1 = polar(cx, cy, rExterno, fim);
  const p2 = polar(cx, cy, rInterno, fim);
  const p3 = polar(cx, cy, rInterno, inicio);
  return (
    `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} ` +
    `A ${rExterno} ${rExterno} 0 ${grande} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} ` +
    `L ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} ` +
    `A ${rInterno} ${rInterno} 0 ${grande} 0 ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} Z`
  );
}

/**
 * Gráfico de pizza/rosca com legenda.
 *
 * Escolhido no lugar da curva de linha porque a pergunta real do vendedor é
 * "qual lanche mais sai?", e isso se lê por área — não por ângulo de uma reta.
 */
export default function GraficoPizza({
  fatias,
  centroTitulo,
  centroSub,
  formatarValor,
  maximoLegenda = 6,
}: Props) {
  const [largura, setLargura] = useState(0);

  const total = fatias.reduce((soma, f) => soma + (Number(f.valor) || 0), 0);

  const itens = useMemo(() => {
    const ordenadas = [...fatias]
      .filter((f) => (Number(f.valor) || 0) > 0)
      .sort((a, b) => b.valor - a.valor);

    const visiveis = ordenadas.slice(0, maximoLegenda);
    const resto = ordenadas.slice(maximoLegenda);
    const somaResto = resto.reduce((soma, f) => soma + f.valor, 0);

    const lista = visiveis.map((f, i) => ({ ...f, cor: PALETA[i % PALETA.length] }));
    if (somaResto > 0) {
      lista.push({
        id: "__outros__",
        rotulo: "Outros",
        valor: somaResto,
        detalhe: `${resto.length} produto${resto.length === 1 ? "" : "s"}`,
        cor: PALETA[lista.length % PALETA.length],
      });
    }

    let angulo = -90;
    return lista.map((item) => {
      const fracao = total > 0 ? item.valor / total : 0;
      const inicio = angulo;
      const fim = angulo + fracao * 360;
      angulo = fim;
      return { ...item, fracao, inicio, fim };
    });
  }, [fatias, total, maximoLegenda]);

  function aoMedir(e: LayoutChangeEvent) {
    const nova = e.nativeEvent.layout.width;
    if (nova > 0 && Math.abs(nova - largura) > 1) setLargura(nova);
  }

  const tamanho = Math.max(140, Math.min(200, largura || 180));
  const cx = tamanho / 2;
  const rExterno = tamanho / 2 - 2;
  const rInterno = rExterno - ESPESSURA;
  const unica = itens.length === 1;

  return (
    <View>
      <View style={styles.rosca} onLayout={aoMedir}>
        {largura > 0 && (
          <Svg width={tamanho} height={tamanho}>
            <G>
              {/* Anel de fundo: some quando não há nada a mostrar */}
              <Circle
                cx={cx}
                cy={cx}
                r={(rExterno + rInterno) / 2}
                stroke={colors.surfaceAlt}
                strokeWidth={ESPESSURA}
                fill="none"
              />

              {itens.map((item) => {
                // Fatia única = anel inteiro: arco de 360° não existe em SVG.
                if (unica) {
                  return (
                    <Circle
                      key={item.id}
                      cx={cx}
                      cy={cx}
                      r={(rExterno + rInterno) / 2}
                      stroke={item.cor}
                      strokeWidth={ESPESSURA}
                      fill="none"
                    />
                  );
                }
                const folga = item.fim - item.inicio > ESPACO_GRAU * 2 ? ESPACO_GRAU : 0;
                return (
                  <Path
                    key={item.id}
                    d={caminhoFatia(cx, cx, rExterno, rInterno, item.inicio + folga / 2, item.fim - folga / 2)}
                    fill={item.cor}
                  />
                );
              })}
            </G>
          </Svg>
        )}

        <View style={styles.miolo} pointerEvents="none">
          <Text style={styles.mioloTitulo} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {centroTitulo ?? (formatarValor ? formatarValor(total) : String(total))}
          </Text>
          {!!centroSub && <Text style={styles.mioloSub}>{centroSub}</Text>}
        </View>
      </View>

      {itens.length > 0 && (
        <View style={styles.legenda}>
          {itens.map((item) => (
            <View key={item.id} style={styles.legendaLinha}>
              <View style={[styles.legendaPonto, { backgroundColor: item.cor }]} />
              <Text style={styles.legendaRotulo} numberOfLines={1}>
                {item.rotulo}
              </Text>
              <Text style={styles.legendaValor}>
                {item.detalhe ?? (formatarValor ? formatarValor(item.valor) : String(item.valor))}
              </Text>
              <Text style={styles.legendaPercentual}>{Math.round(item.fracao * 100)}%</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rosca: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sm },
  miolo: { position: 'absolute', alignItems: 'center', paddingHorizontal: spacing.md },
  mioloTitulo: { color: colors.text, fontSize: 20, fontWeight: '900' },
  mioloSub: { color: colors.textLight, fontSize: 10, marginTop: 2 },

  legenda: { marginTop: spacing.lg, gap: spacing.sm },
  legendaLinha: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  legendaPonto: { width: 10, height: 10, borderRadius: 5 },
  legendaRotulo: { flex: 1, color: colors.textSecondary, fontSize: 13 },
  legendaValor: { color: colors.text, fontSize: 13, fontWeight: '700' },
  legendaPercentual: {
    color: colors.textLight,
    fontSize: 12,
    fontWeight: '700',
    minWidth: 38,
    textAlign: 'right',
    borderRadius: borderRadius.sm,
  },
});