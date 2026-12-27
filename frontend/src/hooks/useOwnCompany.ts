import { useEffect, useState } from 'react';
import { fetchOwnCompany, saveOwnCompany } from '@/lib/api';
import type { OwnCompany } from '@/types';

export function useOwnCompany() {
  const [company, setCompany] = useState<OwnCompany | null>(null);

  useEffect(() => {
    let active = true;
    // Without it, the dashboard simply shows the competitors alone
    fetchOwnCompany()
      .then((data) => active && setCompany(data))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  /** Shown at once, and taken back if it can't be saved. */
  const saveMutation = async (next: OwnCompany) => {
    setCompany(next);
    try {
      await saveOwnCompany(next);
    } catch (err: unknown) {
      setCompany(company);
      throw err;
    }
  };

  return { queries: { company }, mutations: { saveMutation } };
}
