import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from "react-native";
import { collection, query, where, getDocs } from "firebase/firestore";
import { db, auth } from "../database/database";
import { colors, spacing } from "../styles/theme";
import BottomNavigation from "../components/BottomNavigation";
import HeaderVendedor from "../components/HeaderVendedor";
import SearchBar from "../components/SearchBar";
import { ABAS_VENDEDOR } from "../navigation/tabs";
import { STATUS_ENTREGAR } from "../services/statusPedido";

export default function PedidosRecebidos({ navigation }: any) {
  const [pedidos, setPedidos] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busca, setBusca] = useState("");

  async function buscarPedidos() {
    if (!auth.currentUser) return;
    try {
      const q = query(
        collection(db, "pedidos"),
        where("vendedorId", "==", auth.currentUser.uid),
        where("status", "in", [...STATUS_ENTREGAR])
      );
      const snapshot = await getDocs(q);
      const lista = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPedidos(lista);
    } catch (error) {
      console.log(error);
      Alert.alert("Erro", "Não foi possível carregar os pedidos");
    }
  }

  useEffect(() => {
    buscarPedidos();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await buscarPedidos();
    setRefreshing(false);
  };

  function formatarData(data: any) {
    if (!data) return "Data não informada";
    if (data.toDate) return data.toDate().toLocaleDateString("pt-BR");
    return new Date(data).toLocaleDateString("pt-BR");
  }

  function formatarHorario(data: any) {
    if (!data) return "";
    const d = data.toDate ? data.toDate() : new Date(data);
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  const pedidosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return pedidos;
    return pedidos.filter((p) => {
      const nome = (p.compradorNome || "").toLowerCase();
      // Sem nome gravado (pedidos antigos) ainda dá para achar pelo número do pedido.
      const fallback = p.compradorId ? `aluno #${p.compradorId.slice(-6)}` : "";
      return nome.includes(termo) || fallback.includes(termo) || p.id.slice(-6).includes(termo);
    });
  }, [pedidos, busca]);

  function renderPedido({ item }: any) {
    const itensTexto = item.lanches?.map((l: any) => `${l.quantidade}x ${l.nome}`).join(", ");

    return (
      <View style={styles.card}>
        <Text style={styles.pedidoId}>Pedido #{item.id.slice(-6)}</Text>
        <Text style={styles.cliente}>Cliente: {item.compradorNome || (item.compradorId ? `Aluno #${item.compradorId.slice(-6)}` : "não informado")}</Text>
        <Text style={styles.data}>Data: {formatarData(item.criadoEm)} às {formatarHorario(item.criadoEm)}</Text>
        <Text style={styles.itens}>📦 Itens: {itensTexto}</Text>
        <Text style={styles.local}>📍 Retirada: {item.lanches?.[0]?.localRetirada || "Local não informado"}</Text>
        <Text style={styles.total}>Total: R$ {Number(item.total || 0).toFixed(2)}</Text>

        {/* Ler o QR já é a retirada: o pedido sai desta lista e passa a contar como venda. */}
        <TouchableOpacity
          style={styles.botaoConfirmar}
          onPress={() => navigation.navigate("LerQRCode", { pedidoId: item.id, codigoNumerico: item.codigoNumerico })}
        >
          <Text style={styles.botaoTexto}>📷 Confirmar entrega</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <HeaderVendedor navigation={navigation} tela="Pedidos recebidos" />

      <Text style={styles.titulo}>Pedidos Pendentes</Text>

      <View style={styles.buscaArea}>
        <SearchBar
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar pedido pelo nome do cliente..."
        />
        <Text style={styles.buscaContagem}>
          {busca.trim()
            ? `${pedidosFiltrados.length} de ${pedidos.length} pedido(s)`
            : `${pedidos.length} pedido(s) aguardando`}
        </Text>
      </View>

      <FlatList
        data={pedidosFiltrados}
        keyExtractor={(item) => item.id}
        renderItem={renderPedido}
        contentContainerStyle={styles.lista}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text style={styles.vazio}>
            {busca.trim() ? `Nenhum pedido de "${busca.trim()}"` : "Nenhum pedido pendente"}
          </Text>
        }
      />

      <BottomNavigation
        abas={ABAS_VENDEDOR}
        ativa="PedidosRecebidos"
        onSelect={(key) => key !== "PedidosRecebidos" && navigation.navigate(key)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  titulo: {
    fontSize: 24,
    fontWeight: "bold",
    color: colors.text,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  lista: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl },
  buscaArea: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.sm },
  buscaContagem: { fontSize: 12, color: colors.textLight, paddingHorizontal: spacing.xs },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 15, marginBottom: 15, elevation: 2 },
  pedidoId: { fontSize: 16, fontWeight: "bold", marginBottom: 5, color: colors.text },
  cliente: { fontSize: 14, color: colors.text, marginBottom: 2 },
  data: { fontSize: 12, color: colors.textSecondary, marginBottom: 4 },
  itens: { fontSize: 13, color: colors.textSecondary, marginBottom: 4, fontWeight: "500" },
  local: { fontSize: 12, color: colors.textSecondary, marginBottom: 5, fontStyle: "italic" },
  total: { fontSize: 16, fontWeight: "bold", color: colors.success, marginBottom: 10 },
  botaoConfirmar: { backgroundColor: colors.success, padding: 10, borderRadius: 8, alignItems: "center" },
  botaoTexto: { color: colors.white, fontWeight: "bold" },
  vazio: { textAlign: "center", marginTop: 40, fontSize: 16, color: colors.textLight },
});