const { MercadoPagoConfig, Payment } = require('mercadopago');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!accessToken) {
    console.error('❌ Token do Mercado Pago não configurado');
    return res.status(500).json({ error: 'Token não configurado' });
  }

  const { total, itens, pedidoId, email } = req.body;
  if (!total || !itens || !itens.length || !pedidoId) {
    return res.status(400).json({ error: 'Dados incompletos' });
  }
  if (!email) {
    return res.status(400).json({ error: 'E-mail do comprador é obrigatório' });
  }

  const client = new MercadoPagoConfig({ accessToken });
  const payment = new Payment(client);

  try {
    const descricao = itens
      .map(item => `${item.quantidade}x ${item.nome}`)
      .join(', ')
      .slice(0, 200);

    const body = {
      transaction_amount: Number(total),
      description: descricao || 'Pedido',
      payment_method_id: 'pix',
      external_reference: pedidoId,
      notification_url: `https://${req.headers.host}/api/webhook`,
      payer: { email },
    };

    const response = await payment.create({
      body,
      requestOptions: { idempotencyKey: pedidoId },
    });
    console.log('✅ Pagamento PIX criado:', response.id);

    // Extrai os dados do PIX (QR Code base64 e texto)
    const qrCodeBase64 = response.point_of_interaction?.transaction_data?.qr_code_base64 || null;
    const qrCodeText = response.point_of_interaction?.transaction_data?.qr_code || null;

    if (!qrCodeBase64) {
      console.error('❌ QR Code não gerado. Verifique se o Access Token é de PRODUÇÃO e se o PIX está ativo na conta.');
      return res.status(500).json({ error: 'QR Code não gerado. Use Access Token de produção.' });
    }

    res.status(200).json({
      paymentId: response.id,
      preferenceId: response.id,
      qrCode: `data:image/png;base64,${qrCodeBase64}`,
      qrCodeText,
      externalReference: pedidoId,
    });
  } catch (error) {
    console.error('❌ Erro ao criar pagamento PIX:', error);
    res.status(500).json({ error: 'Erro interno ao criar pagamento' });
  }
};