import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { auth, db } from "../database/database";
import { colors, spacing, borderRadius, typography } from "../styles/theme";

type LancheEstoque = {
  id: string;
  nome?: string;
  quantidadeDisponivel?: number | null;
};

function temControleDeEstoque(lanche: LancheEstoque): boolean {
  const q = lanche?.quantidadeDisponivel;
  return q !== undefined && q !== null && Number.isFinite(Number(q));
}

/**
 * Alerta de estoque do próprio vendedor: some sozinho quando não há lanche
 * esgotado nem com 2 unidades ou menos. Lê em tempo real os lanches do dono.
 */
export default function EstoqueAlerta({ style }: { style?: StyleProp<ViewStyle> }) {
  const [lanches, setLanches] = useState<LancheEstoque[]>([]);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;

    return onSnapshot(
      query(collection(db, "lanches"), where("userId", "==", uid)),
      (snapshot) => {
        const lista = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as LancheEstoque);
        setLanches(lista);
      },
      (error) => console.log("Não foi possível carregar o estoque:", error)
    );
  }, []);

  const comEstoque = lanches.filter(temControleDeEstoque);
  const estoqueBaixo = comEstoque.filter((l) => {
    const q = Number(l.quantidadeDisponivel);
    return q > 0 && q <= 2;
  });
  const esgotados = comEstoque.filter((l) => Number(l.quantidadeDisponivel) <= 0);

  if (!estoqueBaixo.length && !esgotados.length) return null;

  return (
    <View style={[styles.alerta, style]}>
      <Text style={styles.titulo}>⚠️ Atenção ao estoque</Text>
      {esgotados.length > 0 && (
        <Text style={styles.texto}>
          Esgotado: {esgotados.map((l) => l.nome || "Lanche").join(", ")}
        </Text>
      )}
      {estoqueBaixo.length > 0 && (
        <Text style={styles.texto}>
          Acabando (2 ou menos):{" "}
          {estoqueBaixo
            .map((l) => `${l.nome || "Lanche"} (${Number(l.quantidadeDisponivel)})`)
            .join(", ")}
        </Text>
      )}
      <Text style={styles.dica}>Reponha ou edite o lanche para continuar vendendo.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  alerta: {
    backgroundColor: "rgba(255,196,0,0.12)",
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: 4,
  },
  titulo: { ...typography.h3, fontSize: 15, color: colors.white },
  texto: { fontSize: 13, color: colors.text, lineHeight: 18 },
  dica: { fontSize: 11, color: colors.textLight, marginTop: 2 },
});
