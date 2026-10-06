import { useState, useRef } from 'react';
import { Alert } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { doc, updateDoc, getDoc } from 'firebase/firestore';
import { db, auth } from '../database/database';
import { ehPedidoConcluido, ehPedidoPendenteDeEntrega } from '../services/statusPedido';

export function useLerQRCodeLogic(route: any, navigation: any) {
  const pedidoId = route.params?.pedidoId;
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [loading, setLoading] = useState(false);
  const [codigoDigitado, setCodigoDigitado] = useState('');
  const [usandoCodigo, setUsandoCodigo] = useState(false);
  const qrLock = useRef(false);

  /**
   * A leitura do QR é o ato da retirada: o pedido sai da lista de pendentes,
   * passa a contar no gráfico de vendas e libera a avaliação do comprador.
   * Por isso não existe mais o passo "homologar" — ler o QR já encerra.
   */
  async function finalizarPedido(id: string) {
    const pedidoRef = doc(db, 'pedidos', id);
    const pedidoSnap = await getDoc(pedidoRef);
    if (!pedidoSnap.exists()) {
      Alert.alert('Erro', 'Pedido não encontrado');
      return false;
    }
    const pedido = pedidoSnap.data();

    if (ehPedidoConcluido(pedido.status)) {
      Alert.alert('Aviso', 'Este pedido já foi retirado');
      return false;
    }
    if (!ehPedidoPendenteDeEntrega(pedido.status)) {
      Alert.alert('Aviso', 'Este pedido não está pronto para retirada');
      return false;
    }

    await updateDoc(pedidoRef, { status: 'retirado', retiradoEm: new Date() });
    return true;
  }

  async function handleBarCodeScanned({ data }: { data: string }) {
    if (scanned || loading || qrLock.current) return;
    qrLock.current = true;
    setScanned(true);
    setLoading(true);
    try {
      const qrData = JSON.parse(data);
      const { pedidoId: id, vendedorId } = qrData;
      if (auth.currentUser?.uid !== vendedorId) {
        Alert.alert('Erro', 'Este QR Code não pertence aos seus produtos');
        setScanned(false);
        setLoading(false);
        qrLock.current = false;
        return;
      }
      // O pedido vem da tela que o vendedor escolheu: se o QR for de outro,
      // o vendedor provavelmente está olhando a tela errada.
      if (pedidoId && id !== pedidoId) {
        Alert.alert('Aviso', 'Este QR Code é de outro pedido. Confira o pedido aberto na tela.');
        setScanned(false);
        setLoading(false);
        qrLock.current = false;
        return;
      }
      const sucesso = await finalizarPedido(id);
      if (sucesso) {
        Alert.alert('Sucesso', 'Pedido retirado com sucesso!');
        navigation.goBack();
      } else {
        setScanned(false);
        setLoading(false);
        qrLock.current = false;
      }
    } catch (error) {
      Alert.alert('Erro', 'QR Code inválido');
      setScanned(false);
      setLoading(false);
      qrLock.current = false;
    }
  }

  async function confirmarPorCodigo() {
    if (!codigoDigitado || !pedidoId) {
      Alert.alert('Erro', 'Código inválido ou pedido não identificado');
      return;
    }
    setLoading(true);
    const pedidoRef = doc(db, 'pedidos', pedidoId);
    const pedidoSnap = await getDoc(pedidoRef);
    if (!pedidoSnap.exists()) {
      Alert.alert('Erro', 'Pedido não encontrado');
      setLoading(false);
      return;
    }
    const pedido = pedidoSnap.data();
    if (pedido.codigoNumerico !== codigoDigitado) {
      Alert.alert('Erro', 'Código numérico incorreto');
      setLoading(false);
      return;
    }
    if (auth.currentUser?.uid !== pedido.vendedorId) {
      Alert.alert('Erro', 'Você não tem permissão para finalizar este pedido');
      setLoading(false);
      return;
    }

    if (ehPedidoConcluido(pedido.status)) {
      Alert.alert('Aviso', 'Este pedido já foi retirado');
      setLoading(false);
      return;
    }
    if (!ehPedidoPendenteDeEntrega(pedido.status)) {
      Alert.alert('Aviso', 'Este pedido não está pronto para retirada');
      setLoading(false);
      return;
    }

    await updateDoc(pedidoRef, { status: 'retirado', retiradoEm: new Date() });

    Alert.alert('Sucesso', 'Pedido retirado com sucesso!');
    navigation.goBack();
  }

  return {
    permission,
    requestPermission,
    scanned,
    loading,
    codigoDigitado,
    setCodigoDigitado,
    usandoCodigo,
    setUsandoCodigo,
    /** Pedido escolhido na tela anterior: fica visível durante a leitura. */
    pedidoId,
    handleBarCodeScanned,
    confirmarPorCodigo,
  };
}
