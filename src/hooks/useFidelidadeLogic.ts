import { useState, useEffect, useCallback } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../database/database';
import { MetaFidelidade, progressoDoUsuario, somaCreditos } from '../services/fidelidade';

/**
 * Tela de Fidelidade — SOMENTE LEITURA.
 * Não cria, não edita e não consome crédito: apenas mostra o que já existe em
 * `usuarios/{uid}` (crédito, gasto acumulado e a meta do vendedor). A regra de
 * crédito continua sendo aplicada em useConfirmarPedidoLogic.
 */
export function useFidelidadeLogic() {
  const [credito, setCredito] = useState(0);
  const [meta, setMeta] = useState<MetaFidelidade | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!auth.currentUser) {
      setLoading(false);
      return;
    }
    try {
      setErro(null);
      const snap = await getDoc(doc(db, 'usuarios', auth.currentUser.uid));
      if (snap.exists()) {
        const dados = snap.data();
        setCredito(somaCreditos(dados.creditosFidelidade || {}));
        setMeta(progressoDoUsuario(dados));
      }
    } catch (e: any) {
      setErro(e?.message || 'Não foi possível carregar seu crédito de fidelidade.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  return { credito, meta, loading, erro, recarregar: carregar };
}