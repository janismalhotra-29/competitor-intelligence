'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { errorMessage } from '@/lib/format';
import type { OwnCompany } from '@/types';

interface OwnCompanyDialogProps {
  company: OwnCompany;
  onSave: (company: OwnCompany) => Promise<void>;
  onClose: () => void;
}

export function OwnCompanyDialog({ company, onSave, onClose }: OwnCompanyDialogProps) {
  const [name, setName] = useState(company.name);
  const [price, setPrice] = useState(company.price);
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ ...company, name: name.trim(), price: price.trim() });
      onClose();
    } catch (err: unknown) {
      setProblem(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Dialog title="Your company" description="It is shown next to your competitors, so you can see where you stand." size="sm" onClose={onClose}>
      <form className="own-form" onSubmit={save}>
        <div>
          <label htmlFor="own-name">Name</label>
          <input id="own-name" type="text" required maxLength={60} autoComplete="organization" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="own-price">Cheapest paid plan, per month</label>
          <input id="own-price" type="text" maxLength={20} autoComplete="off" placeholder="$12" value={price} aria-describedby="own-price-help" onChange={(e) => setPrice(e.target.value)} />
          <p id="own-price-help" className="muted">
            Write it with the currency sign your competitors use.
          </p>
        </div>
        {problem && (
          <p className="field-error" role="alert">
            {problem}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={saving || !name.trim()}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>
    </Dialog>
  );
}
