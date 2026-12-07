import React, { useContext, useState, useEffect } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
} from "react-native";
import { CartContext } from "../services/CartContext";
import { collection, query, where, getDocs, orderBy, limit, doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";
import { db, auth } from "../database/database";
import StarRating from "../components/StarRating";
import FoodImage from "../components/FoodImage";
import QuantitySelector from "../components/QuantitySelector";
import PrimaryButton from "../components/PrimaryButton";
import { colors, spacing, borderRadius, shadows } from "../styles/theme";

export default function Produto({ route, navigation }: any) {
  const { produto } = route.params;
  const { adicionarAoCarrinho, getQuantidadeNoCarrinho } = useContext(CartContext);
  const [quantidade, setQuantidade] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [avaliacoes, setAvaliacoes] = useState<any[]>([]);
  const [mediaAvaliacao, setMediaAvaliacao] = useState(0);
  const [loadingAvaliacoes, setLoadingAvaliacoes] = useState(true);
  const [vendedorInfo, setVendedorInfo] = useState<any>(null);
  const [isFavorito, setIsFavorito] = useState(false);

  const precoAtual = produto.promocao && produto.precoPromocional ? produto.precoPromocional : produto.preco;
  const precoOriginal = produto.promocao ? produto.preco : null;
  const descontoPercentual = precoOriginal ? Math.round(((precoOriginal - precoAtual) / precoOriginal) * 100) : 0;
  const categoriasProduto: string[] = Array.isArray(produto.categorias)
    ? produto.categorias
    : produto.categoria
      ? [produto.categoria]
      : [];

  React.useLayoutEffect(() => {
    navigation.setOptions({ title: produto.nome });
  }, [navigation, produto.nome]);

  useEffect(() => {
    verificarFavorito();
    buscarAvaliacoes();
    buscarVendedorInfo();
  }, []);

  async function verificarFavorito() {
    if (!auth.currentUser) return;
    const favoritoId = `${auth.currentUser.uid}_${produto.id}`;
    const favoritoRef = doc(db, "favoritos", favoritoId);
    const docSnap = await getDoc(favoritoRef);
    setIsFavorito(docSnap.exists());
  }

  async function buscarAvaliacoes() {
    try {
      const q = query(
        collection(db, "avaliacoes_produto"),
        where("produtoId", "==", produto.id),
        orderBy("criadoEm", "desc"),
        limit(10)
      );
      const snapshot = await getDocs(q);
      const lista: any[] = [];
      let soma = 0;
      snapshot.forEach((doc) => {
        const data = doc.data();
        lista.push({ id: doc.id, ...data });
        soma += data.nota;
      });
      setAvaliacoes(lista);
      setMediaAvaliacao(lista.length > 0 ? soma / lista.length : 0);
    } catch (error) {
      console.log(error);
    } finally {
      setLoadingAvaliacoes(false);
    }
  }

  async function buscarVendedorInfo() {
    if (!produto.userId) return;
    try {
      const userDoc = await getDoc(doc(db, "usuarios", produto.userId));
      if (userDoc.exists()) setVendedorInfo(userDoc.data());
    } catch (error) {
      console.log(error);
    }
  }

  function incrementar() {
    const limiteEstoque = produto.quantidadeDisponivel || 999;
    const quantidadeNoCarrinho = getQuantidadeNoCarrinho(produto.id);
    const limiteRestante = limiteEstoque - quantidadeNoCarrinho;
    const aindaCabe = limiteRestante - quantidade;

    // Dá para subir enquanto a próxima unidade couber no estoque restante.
    if (aindaCabe <= 0) {
      Alert.alert(
        "Estoque insuficiente",
        limiteRestante <= 0
          ? "Você já adicionou todas as unidades disponíveis ao carrinho"
          : `Apenas ${limiteRestante} unidades disponíveis`
      );
      return;
    }
    setQuantidade(quantidade + 1);
  }

  function decrementar() {
    if (quantidade > 1) setQuantidade(quantidade - 1);
  }

  async function adicionarAoCarrinhoComQuantidade() {
    if (produto.disponivel === false) {
      Alert.alert("Indisponível", "Este lanche não está disponível no momento");
      return;
    }
    const quantidadeEstoque = produto.quantidadeDisponivel || 999;
    const quantidadeNoCarrinho = getQuantidadeNoCarrinho(produto.id);
    const quantidadeTotal = quantidadeNoCarrinho + quantidade;
    
    if (quantidadeTotal > quantidadeEstoque) {
      const restante = quantidadeEstoque - quantidadeNoCarrinho;
      if (restante <= 0) {
        Alert.alert("Estoque insuficiente", "Você já adicionou todas as unidades disponíveis ao carrinho");
      } else {
        Alert.alert("Estoque insuficiente", `Apenas ${restante} unidades disponíveis`);
      }
      return;
    }

    // Reserva o estoque: se já tiver acabado, o próprio Firestore avisa.
    const adicionado = await adicionarAoCarrinho({ ...produto, preco: precoAtual }, quantidade);

    // Anunciante não compra o próprio lanche: sem confirmação visual de carrinho.
    if (!adicionado) return;

    setShowModal(true);
    setTimeout(() => setShowModal(false), 1500);
  }

  async function toggleFavorito() {
    if (!auth.currentUser) {
      Alert.alert("Login necessário", "Faça login para favoritar");
      return;
    }
    const favoritoId = `${auth.currentUser.uid}_${produto.id}`;
    const favoritoRef = doc(db, "favoritos", favoritoId);
    if (isFavorito) {
      await deleteDoc(favoritoRef);
      setIsFavorito(false);
      Alert.alert("Removido", "Lanche removido dos favoritos");
    } else {
      await setDoc(favoritoRef, {
        usuarioId: auth.currentUser.uid,
        lancheId: produto.id,
        criadoEm: new Date()
      });
      setIsFavorito(true);
      Alert.alert("Favoritado", "Lanche adicionado aos favoritos");
    }
  }

  const estaDisponivel = produto.disponivel !== false && (produto.quantidadeDisponivel || 999) > 0;

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.imageContainer}>
          <FoodImage
            uri={produto.imagem}
            style={styles.imagem}
            radius={0}
            fallbackIcon="🍔"
            overlay
          />

          <TouchableOpacity style={styles.favoriteButton} onPress={toggleFavorito} accessibilityLabel="Favoritar">
            <Text style={styles.favoriteIcon}>{isFavorito ? "❤️" : "🤍"}</Text>
          </TouchableOpacity>

          {produto.promocao && (
            <View style={styles.promoBadge}>
              <Text style={styles.promoBadgeText}>-{descontoPercentual}% OFF</Text>
            </View>
          )}

          <View style={styles.imageBottomInfo}>
            <Text style={styles.imagePrice}>R$ {precoAtual.toFixed(2)}</Text>
          </View>
        </View>

        <View style={styles.content}>
          <View style={styles.headerInfo}>
            {categoriasProduto.length > 0 && (
              <View style={styles.categoriaBadges}>
                {categoriasProduto.map((categoria) => (
                  <View
                    key={categoria}
                    style={[styles.categoriaBadge, { backgroundColor: getCorCategoria(categoria) + "15" }]}
                  >
                    <Text style={[styles.categoriaText, { color: getCorCategoriaTexto(categoria) }]}>
                      {getNomeCategoria(categoria)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={styles.ratingSection}>
            <StarRating rating={mediaAvaliacao} readonly={true} tamanho={22} />
            <Text style={styles.ratingText}>{mediaAvaliacao.toFixed(1)} ({avaliacoes.length} avaliações)</Text>
          </View>

          <View style={styles.priceSection}>
            {precoOriginal ? (
              <View style={styles.priceCard}>
                <View>
                  <Text style={styles.precoOriginal}>R$ {precoOriginal.toFixed(2)}</Text>
                  <Text style={styles.preco}>R$ {precoAtual.toFixed(2)}</Text>
                </View>
                <View style={styles.economiaBadge}>
                  <Text style={styles.economiaText}>Economize R$ {(precoOriginal - precoAtual).toFixed(2)}</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.preco}>R$ {precoAtual.toFixed(2)}</Text>
            )}
          </View>

          <View style={styles.statusSection}>
            {estaDisponivel ? (
              <View style={styles.disponivelCard}>
                <View style={styles.statusDot} />
                <View>
                  <Text style={styles.disponivelTitle}>Disponível agora</Text>
                  <Text style={styles.disponivelText}>
                    {produto.quantidadeDisponivel > 0 ? (() => {
                      const noCarrinho = getQuantidadeNoCarrinho(produto.id);
                      const restante = produto.quantidadeDisponivel - noCarrinho;
                      if (noCarrinho > 0) {
                        return `${restante} unidades disponíveis (${noCarrinho} no carrinho)`;
                      }
                      return `${produto.quantidadeDisponivel} unidades em estoque`;
                    })() : "Estoque ilimitado"}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.indisponivelCard}>
                <View style={styles.statusDotIndisponivel} />
                <View>
                  <Text style={styles.indisponivelTitle}>Indisponível</Text>
                  <Text style={styles.indisponivelText}>Não disponível no momento</Text>
                </View>
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>📋 Descrição</Text>
            <Text style={styles.descricao}>{produto.descricao}</Text>
          </View>

          {produto.ingredientes && produto.ingredientes.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>🥗 Ingredientes</Text>
              <View style={styles.ingredientesContainer}>
                {produto.ingredientes.map((ingrediente: string, index: number) => (
                  <View key={index} style={styles.ingredienteTag}>
                    <Text style={styles.ingredienteText}>{ingrediente}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>ℹ️ Informações</Text>
            <View style={styles.infoCard}>
              <View style={styles.infoRow}>
                <View style={styles.infoIconContainer}>
                  <Text style={styles.infoIcon}>⏱️</Text>
                </View>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Tempo de preparo</Text>
                  <Text style={styles.infoValue}>{produto.tempoPreparo || "15-25"} min</Text>
                </View>
              </View>
              <View style={styles.infoDivider} />
              <View style={styles.infoRow}>
                <View style={styles.infoIconContainer}>
                  <Text style={styles.infoIcon}>📍</Text>
                </View>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Retirada</Text>
                  <Text style={styles.infoValue}>Cantina do IFSul</Text>
                </View>
              </View>
              {vendedorInfo && (
                <>
                  <View style={styles.infoDivider} />
                  <View style={styles.infoRow}>
                    <View style={styles.infoIconContainer}>
                      <Text style={styles.infoIcon}>👨‍🍳</Text>
                    </View>
                    <View style={styles.infoContent}>
                      <Text style={styles.infoLabel}>Vendedor</Text>
                      <Text style={styles.infoValue}>{vendedorInfo.nome || "Aluno IFSul"}</Text>
                    </View>
                  </View>
                </>
              )}
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>⭐ Avaliações</Text>
            </View>
            {loadingAvaliacoes ? (
              <ActivityIndicator color={colors.primary} />
            ) : avaliacoes.length === 0 ? (
              <View style={styles.noReviewsContainer}>
                <Text style={styles.noReviewsIcon}>💬</Text>
                <Text style={styles.noReviews}>Ainda não há avaliações</Text>
              </View>
            ) : (
              avaliacoes.map((avaliacao, index) => (
                <View key={index} style={styles.reviewCard}>
                  <View style={styles.reviewUserRow}>
                    <View style={styles.reviewAvatar}>
                      <Text style={styles.reviewAvatarText}>👤</Text>
                    </View>
                    <Text style={styles.reviewUser} numberOfLines={1}>
                      Aluno #{avaliacao.compradorId?.slice(-6)}
                    </Text>
                  </View>
                  {/* Estrelas abaixo do nome: em linha só elas estouram o card com fonte grande. */}
                  <StarRating rating={avaliacao.nota} readonly tamanho={16} style={styles.reviewStars} />
                  {avaliacao.comentario && <Text style={styles.reviewComment}>"{avaliacao.comentario}"</Text>}
                  <Text style={styles.reviewDate}>
                    {new Date(avaliacao.criadoEm?.toDate()).toLocaleDateString("pt-BR")}
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>

      {estaDisponivel && (
        <View style={styles.bottomBar}>
          <QuantitySelector quantidade={quantidade} onDecrease={decrementar} onIncrease={incrementar} />
          <PrimaryButton
            title={`Adicionar • R$ ${(precoAtual * quantidade).toFixed(2)}`}
            onPress={adicionarAoCarrinhoComQuantidade}
            variant="white"
            style={styles.botaoComprar}
          />
        </View>
      )}

      <Modal transparent={true} visible={showModal} animationType="fade">
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalIconContainer}>
              <Text style={styles.modalIcon}>✅</Text>
            </View>
            <Text style={styles.modalText}>Adicionado ao carrinho!</Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function getCorCategoria(categoria: string): string {
  const cores: Record<string, string> = {
    lanche: colors.category.lanche,
    bebida: colors.category.bebida,
    doce: colors.category.doce,
    promocao: colors.category.promocao,
  };
  return cores[categoria] || colors.primary;
}
function getCorCategoriaTexto(categoria: string): string {
  const cores: Record<string, string> = {
    lanche: colors.categoryText.lanche,
    bebida: colors.categoryText.bebida,
    doce: colors.categoryText.doce,
    promocao: colors.categoryText.promocao,
  };
  return cores[categoria] || colors.primaryText;
}
function getNomeCategoria(categoria: string): string {
  const nomes: Record<string, string> = { lanche: "🍔 Lanche", bebida: "🥤 Bebida", doce: "🍰 Doce", promocao: "🎉 Promoção" };
  return nomes[categoria] || "📦 Produto";
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { paddingBottom: 100 },
  imageContainer: { position: "relative", height: 320, backgroundColor: colors.card },
  imagem: { width: "100%", height: "100%", resizeMode: "cover" },
  imageOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 100,
    backgroundColor: "transparent",
  },
  favoriteButton: {
    position: "absolute",
    top: spacing.md,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.92)",
    justifyContent: "center",
    alignItems: "center",
  },
  favoriteIcon: { fontSize: 20 },
  promoBadge: {
    position: "absolute",
    bottom: 60,
    right: 20,
    backgroundColor: colors.danger,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
  },
  promoBadgeText: { color: colors.white, fontWeight: "bold", fontSize: 14 },
  imageBottomInfo: {
    position: "absolute",
    bottom: 16,
    left: 20,
  },
  imagePrice: { fontSize: 28, fontWeight: "bold", color: colors.white, textShadowColor: "rgba(0,0,0,0.5)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  content: { padding: spacing.xl },
  headerInfo: { marginBottom: spacing.md },
  categoriaBadges: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  categoriaBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    marginBottom: spacing.sm,
  },
  categoriaText: { fontSize: 12, fontWeight: "600" },
  ratingSection: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", rowGap: spacing.xs, marginBottom: spacing.lg },
  ratingText: { marginLeft: 8, fontSize: 14, color: colors.textSecondary, flexShrink: 1 },
  priceSection: { marginBottom: spacing.lg },
  priceCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.primary + "08",
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
  },
  precoOriginal: { fontSize: 14, color: colors.textLight, textDecorationLine: "line-through" },
  preco: { fontSize: 30, fontWeight: "bold", color: colors.primaryText },
  economiaBadge: {
    backgroundColor: colors.success + "20",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  economiaText: { fontSize: 12, color: colors.success, fontWeight: "600" },
  statusSection: { marginBottom: spacing.xl },
  disponivelCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.success + "10",
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
  },
  statusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.success, marginRight: 12 },
  disponivelTitle: { fontSize: 14, fontWeight: "bold", color: colors.success },
  disponivelText: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  indisponivelCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.danger + "10",
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
  },
  statusDotIndisponivel: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger, marginRight: 12 },
  indisponivelTitle: { fontSize: 14, fontWeight: "bold", color: colors.danger },
  indisponivelText: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  section: { marginBottom: spacing.xl },
  sectionTitle: { fontSize: 17, fontWeight: "bold", color: colors.text, marginBottom: spacing.md },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md },
  descricao: { fontSize: 15, color: colors.textSecondary, lineHeight: 23 },
  ingredientesContainer: { flexDirection: "row", flexWrap: "wrap" },
  ingredienteTag: {
    backgroundColor: colors.primary + "10",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    marginRight: 8,
    marginBottom: 8,
  },
  ingredienteText: { fontSize: 13, color: colors.primaryText, fontWeight: "500" },
  infoCard: { backgroundColor: colors.card, borderRadius: borderRadius.lg, padding: spacing.lg, ...shadows.small },
  infoRow: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.sm },
  infoIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary + "10",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  infoIcon: { fontSize: 18 },
  infoContent: { flex: 1 },
  infoLabel: { fontSize: 11, color: colors.textLight, marginBottom: 2 },
  infoValue: { fontSize: 14, color: colors.text, fontWeight: "500" },
  infoDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  noReviewsContainer: { alignItems: "center", paddingVertical: 30 },
  noReviewsIcon: { fontSize: 40, marginBottom: spacing.sm },
  noReviews: { textAlign: "center", color: colors.textLight, fontSize: 14 },
  reviewCard: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadows.small,
  },
  reviewUserRow: { flexDirection: "row", alignItems: "center", marginBottom: spacing.sm },
  reviewAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary + "20",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  reviewAvatarText: { fontSize: 14 },
  reviewUser: { fontSize: 14, fontWeight: "500", color: colors.text, flexShrink: 1 },
  reviewStars: { marginBottom: spacing.sm },
  reviewComment: { fontSize: 14, color: colors.textSecondary, marginBottom: spacing.sm, fontStyle: "italic", lineHeight: 20 },
  reviewDate: { fontSize: 11, color: colors.textLight },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    padding: spacing.lg,
    paddingBottom: Platform.OS === "ios" ? 30 : spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadows.medium,
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  quantidadeContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
    padding: spacing.xs,
  },
  quantidadeButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.surfaceAlt,
    borderRadius: borderRadius.md,
    ...shadows.small,
  },
  quantidadeButtonText: { fontSize: 22, fontWeight: "bold", color: colors.primaryText },
  quantidade: { fontSize: 20, fontWeight: "bold", marginHorizontal: spacing.lg, color: colors.text },
  botaoComprar: {
    flex: 1,
    marginLeft: spacing.md,
  },
  modalContainer: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.overlay },
  modalContent: {
    backgroundColor: colors.card,
    padding: spacing.xxl,
    borderRadius: borderRadius.xl,
    alignItems: "center",
    ...shadows.large,
  },
  modalIconContainer: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: colors.success + "15",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  modalIcon: { fontSize: 36 },
  modalText: { fontSize: 16, fontWeight: "bold", color: colors.text },
});
