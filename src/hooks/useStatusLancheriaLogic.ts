import { useMemo } from 'react';
import { minutosDePreparo } from '../services/tempoPreparo';

/**
 * Status da lancheria calculado a partir dos lanches REAIS do Firestore.
 * Não inventa dados: se o vendedor marcou tudo como indisponível,
 * o card mostra "FECHADO".
 */
export function useStatusLancheriaLogic(lanches: any[]) {
  return useMemo(() => {
    const disponiveis = (lanches || []).filter((l) => l?.disponivel !== false);
    const tempos = disponiveis
      .map((l) => minutosDePreparo(l?.tempoPreparo))
      .filter((t): t is number => t !== null && t > 0);

    return {
      disponiveis: disponiveis.length,
      preparoMin: tempos.length ? Math.min(...tempos) : null,
    };
  }, [lanches]);
}
