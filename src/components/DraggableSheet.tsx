import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Modal, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, borderRadius, shadows } from '../styles/theme';

/** Fração da altura percorrida que, sozinha, já vale como "quer fechar". */
const FRACAO_PARA_FECHAR = 0.35;
/** px/ms: um flick para baixo dispensa a distancia minima. */
const VELOCIDADE_PARA_FECHAR = 0.7;
/** Puxar para cima so da resistencia, nunca expande alem da altura aberta. */
const RESISTENCIA_PARA_CIMA = 0.2;
/** Abaixo disso o arrasto e ruido de toque e nao deve roubar o responder. */
const ARRASTE_MINIMO = 8;

type Props = {
  visivel: boolean;
  onFechar: () => void;
  /** Faixa arrastavel: alca + titulos, sempre acima do conteudo rolavel. */
  cabecalho?: React.ReactNode;
  children?: React.ReactNode;
};

/**
 * Bottom sheet que pode ser dispensado arrastando a alca para baixo.
 *
 * A animacao usa `Animated` com `useNativeDriver` e um unico valor compartilhado
 * (`deslize`) tanto para a translacao da folha quanto para o fade do fundo. O
 * `Modal` roda com `animationType="none"` para nao competir com esse valor: se
 * o SO tambem animasse, o gesto brigaria com a animacao nativa.
 */
export default function DraggableSheet({ visivel, onFechar, cabecalho, children }: Props) {
  const insets = useSafeAreaInsets();
  const alturaTela = Dimensions.get('window').height;

  const [altura, setAltura] = useState(0);
  const deslize = useRef(new Animated.Value(alturaTela)).current;
  /** Deslocamento no instante em que o dedo encostou, para o arrasto nao acumular. */
  const baseArrasto = useRef(0);

  // `onFechar` costuma ser uma funcao recriada a cada render do pai; o ref
  // mantem o callback de animacao estavel sem perder a referencia mais nova.
  const fecharRef = useRef(onFechar);
  fecharRef.current = onFechar;

  const fechar = useCallback(() => {
    Animated.timing(deslize, {
      toValue: alturaTela,
      duration: 190,
      useNativeDriver: true,
    }).start(() => fecharRef.current());
  }, [alturaTela, deslize]);

  const voltarAoTopo = useCallback(() => {
    Animated.spring(deslize, {
      toValue: 0,
      damping: 26,
      stiffness: 240,
      mass: 0.7,
      // Sem ultrapassar 0: a folha ja esta na posicao aberta, um overshoot
      // a empurraria para dentro da barra de status.
      overshootClamping: true,
      useNativeDriver: true,
    }).start();
  }, [deslize]);

  // A abertura so dispara depois do primeiro layout: sem a altura medida
  // qualquer distancia de partida seria um chute e a folha pisaria.
  useEffect(() => {
    if (!visivel) return;
    if (altura === 0) {
      deslize.setValue(alturaTela);
      return;
    }
    Animated.spring(deslize, {
      toValue: 0,
      damping: 28,
      stiffness: 280,
      mass: 0.7,
      overshootClamping: true,
      useNativeDriver: true,
    }).start();
  }, [visivel, altura, deslize, alturaTela]);

  const gesto = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          g.dy > ARRASTE_MINIMO && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderGrant: () => {
          deslize.stopAnimation();
          // Invariante do componente: parada, a folha esta sempre em 0.
          // Ler o valor aqui (e nao em `stopAnimation`) evita correr com o
          // callback assincrono e ter um salto no primeiro `onMove`.
          baseArrasto.current = 0;
        },
        onPanResponderMove: (_e, g) => {
          const alvo = baseArrasto.current + g.dy;
          deslize.setValue(
            g.dy < 0
              ? Math.min(0, alvo * RESISTENCIA_PARA_CIMA)
              : Math.min(alturaTela, alvo)
          );
        },
        onPanResponderRelease: (_e, g) => {
          const percorrido = baseArrasto.current + g.dy;
          const flickParaBaixo = g.vy > VELOCIDADE_PARA_FECHAR;
          const flickParaCima = g.vy < -VELOCIDADE_PARA_FECHAR;
          const longe = percorrido > (altura || alturaTela) * FRACAO_PARA_FECHAR;

          if (!flickParaCima && (flickParaBaixo || longe)) {
            fechar();
            return;
          }
          voltarAoTopo();
        },
        onPanResponderTerminate: voltarAoTopo,
      }),
    [altura, alturaTela, deslize, fechar, voltarAoTopo]
  );

  const fundoAnimado = useMemo(
    () => ({
      opacity: deslize.interpolate({
        inputRange: [0, alturaTela * 0.5],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      }),
    }),
    [alturaTela, deslize]
  );

  return (
    <Modal
      transparent
      visible={visivel}
      animationType="none"
      statusBarTranslucent
      onRequestClose={fechar}
    >
      <View style={styles.raiz}>
        {visivel && (
          <Animated.View style={[styles.fundo, fundoAnimado]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={fechar}
              accessibilityRole="button"
              accessibilityLabel="Fechar"
            />
          </Animated.View>
        )}

        <Animated.View
          style={[
            styles.folha,
            {
              maxHeight: alturaTela * 0.92,
              paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.md,
              transform: [{ translateY: deslize }],
            },
          ]}
          onLayout={(e) => setAltura(e.nativeEvent.layout.height)}
        >
          <View
            style={styles.faixaArraste}
            {...gesto.panHandlers}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Detalhes do pedido. Arraste para baixo para fechar."
          >
            {cabecalho}
            <Text style={styles.dicaArraste}>Arraste para baixo para fechar</Text>
          </View>

          <View style={styles.conteudo}>{children}</View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, justifyContent: 'flex-end' },
  fundo: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  folha: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xxl,
    borderTopRightRadius: borderRadius.xxl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    ...shadows.large,
  },
  // Alvo generoso de proposito: se a faixa for pequena demais o usuario
  // arrasta o meio da folha (que rola) e conclui que nao funciona. As margens
  // negativas fazem a faixa chegar nas bordas da tela, e o `minHeight` garante
  // area de toque mesmo sem cabecalho. Sem alca: o tracinho sugeria arrastar a
  // folha inteira, o que nao acontece — quem segura e so essa faixa.
  faixaArraste: {
    marginHorizontal: -spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    minHeight: 92,
    justifyContent: 'center',
  },
  dicaArraste: {
    color: colors.textLight,
    fontSize: 11,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  conteudo: { flexShrink: 1 },
});