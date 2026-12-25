'use client';

import React, { useState } from 'react';
import { toast } from '@xenon-kit/web';
import { domainOf, errorMessage } from '@/lib/format';

interface AddCompetitorProps {
  onAdd: (url: string) => Promise<void>;
  adding: boolean;
}

export function AddCompetitor({ onAdd, adding }: AddCompetitorProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const typed = value.trim();
    if (!typed) return;
    const url = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
    setError('');
    try {
      await onAdd(url);
      setValue('');
      toast.success(`Added ${domainOf(url)}`, { description: 'Choose Check now to save its first snapshot.' });
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  return (
    <form className="add" onSubmit={submit}>
      <label htmlFor="competitor-url">Page to watch</label>
      <div className="add-row">
        <input
          id="competitor-url"
          type="text"
          inputMode="url"
          autoComplete="off"
          placeholder="company.com/pricing"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? 'competitor-url-error' : undefined}
        />
        <button type="submit" className="btn btn-primary" disabled={adding}>
          {adding ? 'Adding…' : 'Add competitor'}
        </button>
      </div>
      {error && (
        <p id="competitor-url-error" className="field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
