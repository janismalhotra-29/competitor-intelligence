import { useEffect, useState } from 'react';
import { fetchBattlecard } from '@/lib/api';
import { errorMessage } from '@/lib/format';
import type { BattlecardPayload } from '@/types';

export function useBattlecard() {
  const [battlecard, setBattlecard] = useState<BattlecardPayload | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchBattlecard()
      .then((data) => active && setBattlecard(data))
      .catch((err: unknown) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, []);

  return { queries: { battlecard, error, loading: !battlecard && !error } };
}
