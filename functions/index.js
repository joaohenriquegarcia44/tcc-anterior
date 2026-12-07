const {defineSecret} = require('firebase-functions/params');
const functions = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();

const mercadopagoToken = defineSecret('MERCADOPAGO_TOKEN');

exports.createPreference = functions.https.onRequest(
  {secrets: [mercadopagoToken]},
  async (req, res) => {
  try {
    // ===== CORS =====
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      return res.status(200).end();
    }
    if (req.method !== 'POST') {
      return res.status(405).json({error: 'Method not allowed'});
    }

    // ===== Importação dinâmica do SDK =====
    const {MercadoPagoConfig, Payment} = require('mercadopago');

    // ===== Token =====
    const accessToken = mercadopagoToken.value();
    console.log('🔑 Token obtido?', !!accessToken);
    if (!accessToken) {
      console.error('❌ Token do Mercado Pago não configurado');
      return res.status(500).json({error: 'Token não configurado'});
    }

    // ===== Validação do body =====
    // Um checkout pode gerar vários pedidos (um por vendedor): o total é pago
    // de uma vez e o `external_reference` guarda a lista para o webhook.
    const {total, itens, pedidoId, pedidoIds, email} = req.body;
    const ids = Array.isArray(pedidoIds) && pedidoIds.length ? pedidoIds : (pedidoId ? [pedidoId] : []);
    console.log('📦 Body recebido:', {total, itens, pedidoIds: ids, email});
    if (!total || !itens || !itens.length || !ids.length) {
      return res.status(400).json({error: 'Dados incompletos'});
    }
    if (!email) {
      return res.status(400).json({error: 'E-mail do comprador é obrigatório'});
    }
    const externalReference = ids.join(',');

    // ===== Cliente Mercado Pago =====
    // PIX precisa da API de Pagamentos (Checkout Transparente): é a única que
    // devolve `qr_code` e `qr_code_base64` prontos na criação. A API de
    // Preferences (Checkout Pro) não gera o QR nesse momento — era isso que
    // causava o erro 500 "QR Code não gerado".
    const client = new MercadoPagoConfig({accessToken});
    const payment = new Payment(client);

    const descricao = itens
      .map((item) => `${item.quantidade}x ${item.nome}`)
      .join(', ')
      .slice(0, 200);

    const body = {
      transaction_amount: Number(total),
      description: descricao || 'Pedido',
      payment_method_id: 'pix',
      external_reference: externalReference,
      notification_url: 'https://us-central1-appcaradasrapaduras.cloudfunctions.net/webhook',
      payer: {email},
    };

    console.log('📤 Criando pagamento PIX no MP...');
    const response = await payment.create({
      body,
      requestOptions: {idempotencyKey: externalReference},
    });
    console.log('✅ Pagamento criado:', response.id);
    console.log('🔍 Resposta completa do MP:', JSON.stringify(response, null, 2));

    const transactionData = response.point_of_interaction?.transaction_data || {};
    const qrCodeBase64 = transactionData.qr_code_base64 || null;
    const qrCodeText = transactionData.qr_code || null;

    if (!qrCodeBase64) {
      console.error('❌ QR Code não gerado. Resposta do MP:', JSON.stringify(response, null, 2));
      return res.status(500).json({error: 'QR Code não gerado'});
    }

    res.status(200).json({
      paymentId: response.id,
      preferenceId: response.id,
      qrCode: `data:image/png;base64,${qrCodeBase64}`,
      qrCodeText,
      externalReference,
    });

  } catch (error) {
    console.error('❌ Erro na função createPreference:', error);
    res.status(500).json({error: error.message || 'Erro interno ao criar pagamento'});
  }
});

/**
 * Confirma UM pedido e aplica o crédito de fidelidade uma única vez.
 *
 * O crédito só é liberado aqui, quando o dinheiro realmente entrou — antes,
 * um pedido abandonado já rendia pontos. `fidelidadeAplicada` garante a
 * idempotência: o Mercado Pago pode reenviar o mesmo webhook e o gasto/crédito
 * não podem ser somados duas vezes.
 */
async function confirmarPagamento(pedidoId) {
  const pedidoRef = db.collection('pedidos').doc(pedidoId);

  await db.runTransaction(async (tx) => {
    const pedidoSnap = await tx.get(pedidoRef);
    if (!pedidoSnap.exists) {
      console.log(`⚠️ Pedido ${pedidoId} não encontrado`);
      return;
    }

    const pedido = pedidoSnap.data();
    const compradorId = pedido.compradorId;
    const vendedorId = pedido.vendedorId;
    const marcarFidelidade = !pedido.fidelidadeAplicada;
    const aplicarFidelidade = marcarFidelidade && !!(compradorId && vendedorId);
    const baixarEstoque = !pedido.estoqueBaixado;

    // ===== LEITURAS (o Firestore exige todas antes de qualquer escrita) =====
    let userRef = null;
    let userSnap = null;
    if (aplicarFidelidade) {
      userRef = db.collection('usuarios').doc(compradorId);
      userSnap = await tx.get(userRef);
    }

    const qtdPorLanche = new Map();
    let snapsLanches = [];
    if (baixarEstoque) {
      const itens = Array.isArray(pedido.lanches) ? pedido.lanches : [];
      itens.forEach((item) => {
        const lancheId = item && item.id;
        const qtd = Number(item && item.quantidade) || 0;
        if (!lancheId || qtd <= 0) return;
        qtdPorLanche.set(lancheId, (qtdPorLanche.get(lancheId) || 0) + qtd);
      });

      const refs = Array.from(qtdPorLanche.keys()).map((id) =>
        db.collection('lanches').doc(id),
      );
      snapsLanches = await Promise.all(refs.map((ref) => tx.get(ref)));
    }

    // ===== ESCRITAS =====
    const update = {status: 'pago'};
    if (!pedido.pagoEm) {
      update.pagoEm = admin.firestore.FieldValue.serverTimestamp();
    }

    if (marcarFidelidade) {
      update.fidelidadeAplicada = true;

      if (aplicarFidelidade) {
        const user = userSnap.exists ? userSnap.data() : {};

        const creditos = {...(user.creditosFidelidade || {})};
        const gastos = {...(user.gastosFidelidade || {})};
        const metas = {...(user.metasFidelidade || {})};

        const usado = Number(pedido.descontoPontos) || 0;
        const ganho = Number(pedido.pontosGanhos) || 0;
        const subtotal = Number(pedido.subtotal) || 0;

        creditos[vendedorId] =
          Math.max(0, (Number(creditos[vendedorId]) || 0) - usado) + ganho;
        gastos[vendedorId] = (Number(gastos[vendedorId]) || 0) + subtotal;
        if (pedido.fidelidadeMeta) metas[vendedorId] = pedido.fidelidadeMeta;

        tx.set(
          userRef,
          {
            creditosFidelidade: creditos,
            gastosFidelidade: gastos,
            metasFidelidade: metas,
          },
          {merge: true},
        );
      }
    }

    // O estoque é baixado aqui, no servidor, quando o pagamento é confirmado:
    // o cliente não tem permissão para alterar os lanches do vendedor. A flag
    // `estoqueBaixado` mantém o processo idempotente (o MP reenvia webhooks).
    if (baixarEstoque) {
      snapsLanches.forEach((snap) => {
        if (!snap.exists) return;
        const estoqueAtual = snap.data().quantidadeDisponivel;
        if (estoqueAtual === undefined || estoqueAtual === null) return;
        if (!Number.isFinite(Number(estoqueAtual))) return;

        const baixar = qtdPorLanche.get(snap.id) || 0;
        const novoEstoque = Math.max(
          0,
          Math.floor(Number(estoqueAtual)) - baixar,
        );
        tx.update(snap.ref, {quantidadeDisponivel: novoEstoque});
      });

      update.estoqueBaixado = true;
    }

    tx.update(pedidoRef, update);
  });
}

exports.webhook = functions.https.onRequest(
  {secrets: [mercadopagoToken]},
  async (req, res) => {
  try {
    if (req.method !== 'POST') {
      return res.status(405).send('Method not allowed');
    }

    const {MercadoPagoConfig, Payment} = require('mercadopago');

    const accessToken = mercadopagoToken.value();
    if (!accessToken) {
      console.error('❌ Token do Mercado Pago não configurado');
      return res.status(500).send('Token não configurado');
    }

    const client = new MercadoPagoConfig({accessToken});
    const paymentResource = new Payment(client);

    // O Mercado Pago envia a notificação em dois formatos:
    //  - Webhook: {type: 'payment', data: {id}}
    //  - IPN:     {topic: 'payment', resource: '<id>'}
    const notification = req.body;
    console.log('📬 Webhook recebido:', JSON.stringify(notification, null, 2));

    let paymentId = null;
    if (notification?.type === 'payment' && notification?.data?.id) {
      paymentId = notification.data.id;
    } else if (notification?.topic === 'payment' && notification?.resource) {
      paymentId = notification.resource;
    }

    if (paymentId) {
      // No SDK v3 o `get` devolve o pagamento direto (não `{body}`).
      const paymentData = await paymentResource.get({id: paymentId});
      const status = paymentData.status;
      const external_reference = paymentData.external_reference;

      if (status === 'approved') {
        // `external_reference` pode ser uma lista: um checkout, vários pedidos.
        const ids = String(external_reference || '')
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean);

        for (const pedidoId of ids) {
          await confirmarPagamento(pedidoId);
          console.log(`✅ Pedido ${pedidoId} atualizado para PAGO.`);
        }
      } else {
        console.log(`ℹ️ Pagamento ${paymentId} status: ${status}`);
      }
    }
    res.status(200).send('OK');
  } catch (error) {
    console.error('❌ Erro no webhook:', error);
    res.status(500).send('Erro interno no webhook');
  }
});

/**
 * Confirma um pedido que ficou de graça (créditos de fidelidade/combo cobriram
 * todo o valor). Não passa pelo Mercado Pago: valida que o pedido é do próprio
 * comprador e que o total é zero, e então aplica fidelidade e baixa o estoque
 * reaproveitando o mesmo `confirmarPagamento` do webhook.
 */
exports.confirmarPedidoGratis = functions.https.onRequest(
  async (req, res) => {
  try {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      return res.status(200).end();
    }
    if (req.method !== 'POST') {
      return res.status(405).json({error: 'Method not allowed'});
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7)
      : null;
    if (!token) {
      return res.status(401).json({error: 'Token de autenticação ausente'});
    }

    let uid;
    try {
      const decoded = await admin.auth().verifyIdToken(token);
      uid = decoded.uid;
    } catch (error) {
      return res.status(401).json({error: 'Token inválido'});
    }

    const {pedidoIds} = req.body || {};
    const ids = Array.isArray(pedidoIds) ? pedidoIds.filter(Boolean) : [];
    if (!ids.length) {
      return res.status(400).json({error: 'Pedidos não informados'});
    }

    // Valida todos antes de confirmar qualquer um.
    for (const pedidoId of ids) {
      const snap = await db.collection('pedidos').doc(pedidoId).get();
      if (!snap.exists) {
        return res.status(404).json({error: `Pedido ${pedidoId} não encontrado`});
      }

      const pedido = snap.data();
      if (pedido.compradorId !== uid) {
        return res.status(403).json({error: 'Pedido não pertence ao comprador'});
      }

      const total = Number(pedido.total);
      if (!Number.isFinite(total) || total > 0) {
        return res.status(400).json({error: 'Este pedido não é gratuito'});
      }
    }

    for (const pedidoId of ids) {
      await confirmarPagamento(pedidoId);
      console.log(`✅ Pedido gratuito ${pedidoId} confirmado.`);
    }

    return res.status(200).json({ok: true, pedidos: ids});
  } catch (error) {
    console.error('❌ Erro ao confirmar pedido gratuito:', error);
    return res.status(500).json({error: error.message || 'Erro interno'});
  }
});