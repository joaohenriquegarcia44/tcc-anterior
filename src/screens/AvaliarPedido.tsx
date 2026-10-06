import React from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import StarRating from "../components/StarRating";
import { useAvaliarPedidoLogic } from "../hooks/useAvaliarPedidoLogic";
import { colors, spacing } from "../styles/theme";

export default function AvaliarPedido({ route, navigation }: any) {
  const {
    pedido,
    avaliacoes,
    comentarios,
    avaliacaoVendedor,
    setAvaliacaoVendedor,
    comentarioVendedor,
    setComentarioVendedor,
    setNota,
    setComentario,
    enviarAvaliacoes,
    loading,
  } = useAvaliarPedidoLogic(route, navigation);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
    >
      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={styles.cabecalho}>
          <Text style={styles.titulo}>⭐ Avaliar pedido</Text>
          <Text style={styles.cabecalhoTexto}>
            É aqui que você avalia os lanches que recebeu e o vendedor que fez a entrega. As notas ficam
            visíveis no perfil da loja e ajudam os próximos alunos a escolher.
          </Text>
          <Text style={styles.pedidoId}>Pedido #{pedido.id.slice(-6)}</Text>
        </View>

        {pedido.lanches.map((item: any) => (
          <View key={item.id} style={styles.card}>
            <Text style={styles.produtoNome}>{item.nome}</Text>
            <Text style={styles.label}>Sua nota:</Text>
            <StarRating rating={avaliacoes[item.id] || 0} onRatingPress={(nota) => setNota(item.id, nota)} />
            <Text style={styles.label}>Comentário (opcional):</Text>
            <TextInput
              style={styles.input}
              placeholder="O que achou deste lanche?"
              placeholderTextColor={colors.textSecondary}
              value={comentarios[item.id] || ""}
              onChangeText={(text) => setComentario(item.id, text)}
              multiline
            />
          </View>
        ))}

        <View style={styles.card}>
          <Text style={styles.produtoNome}>Avalie o vendedor</Text>
          <Text style={styles.label}>Nota para o vendedor:</Text>
          <StarRating rating={avaliacaoVendedor} onRatingPress={setAvaliacaoVendedor} />
          <Text style={styles.label}>Comentário (opcional):</Text>
          <TextInput
            style={styles.input}
            placeholder="Como foi o atendimento?"
            placeholderTextColor={colors.textSecondary}
            value={comentarioVendedor}
            onChangeText={setComentarioVendedor}
            multiline
          />
        </View>

        <TouchableOpacity style={styles.botao} onPress={enviarAvaliacoes} disabled={loading}>
          {loading ? <ActivityIndicator color={colors.white} /> : <Text style={styles.botaoTexto}>Enviar Avaliações</Text>}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 16 },
  cabecalho: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 16, marginBottom: 16 },
  // Sem cor explícita o React Native usa preto — invisível no fundo escuro do app.
  titulo: { fontSize: 22, fontWeight: "800", color: colors.text, marginBottom: 8 },
  cabecalhoTexto: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  pedidoId: { fontSize: 12, fontWeight: "700", color: colors.primaryText, marginTop: spacing.md },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 16, marginBottom: 16, elevation: 2 },
  produtoNome: { fontSize: 18, fontWeight: "bold", color: colors.text, marginBottom: 12, textAlign: "center" },
  label: { fontSize: 14, fontWeight: "600", color: colors.textSecondary, marginBottom: 8, marginTop: 8 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, fontSize: 14, textAlignVertical: "top", minHeight: 60, marginBottom: 8, backgroundColor: colors.input, color: colors.text },
  botao: { backgroundColor: colors.primary, padding: 14, borderRadius: 12, alignItems: "center", marginTop: 8, marginBottom: 30 },
  botaoTexto: { color: colors.white, fontSize: 16, fontWeight: "bold" },
});