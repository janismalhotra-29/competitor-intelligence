import { useEffect, useState } from 'react';
import { fetchExecutiveDigest, sendExecutiveDigest } from '@/lib/api';
import { errorMessage } from '@/lib/format';
import type { ExecutiveDigestPayload } from '@/types';

export function useDigest() {
  const [days, setDays] = useState(7);
  const [digest, setDigest] = useState<ExecutiveDigestPayload | null>(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    fetchExecutiveDigest(days)
      .then((data) => {
        if (!active) return;
        setDigest(data);
        setError('');
      })
      .catch((err: unknown) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, [days]);

  const sendMutation = async () => {
    setSending(true);
    try {
      return await sendExecutiveDigest(days);
    } finally {
      setSending(false);
    }
  };

  return {
    queries: { days, digest, error, loading: !error && digest?.periodDays !== days },
    mutations: { setDays, sendMutation, sending },
  };
}
