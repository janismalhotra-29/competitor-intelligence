import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Competitor, Snapshot } from '@/types';
import { Ledger } from './Ledger';

const acme: Competitor = { id: 'acme', url: 'https://acme.example', createdAt: new Date().toISOString() };
const snapshot = (status: string): Snapshot => ({ id: 's', url: acme.url, pageTitle: null, status, capturedAt: new Date().toISOString() });

function show(snapshots: Snapshot[], checking = false) {
  const onCheck = vi.fn();
  render(
    <Ledger
      competitors={[acme]}
      snapshotsMap={{ acme: snapshots }}
      changesMap={{}}
      pricingMap={{}}
      collectingMap={{ acme: checking }}
      now={Date.now()}
      onCheck={onCheck}
    />,
  );
  return onCheck;
}

it('says when a competitor was never checked, and when a check failed', () => {
  show([]);
  expect(screen.getByText('Not checked yet')).toBeTruthy();
  show([snapshot('FAILED')]);
  expect(screen.getByText('Last check failed')).toBeTruthy();
});

it('says that prices are missing instead of guessing them', () => {
  show([snapshot('SUCCESS')]);
  expect(screen.getAllByText('Not found')).toHaveLength(2);
});

it('starts a check', async () => {
  const onCheck = show([]);
  await userEvent.click(screen.getByRole('button', { name: 'Check acme.example now' }));
  expect(onCheck).toHaveBeenCalledWith('acme');
});

it('disables the button while a check runs', () => {
  show([], true);
  expect(screen.getByRole<HTMLButtonElement>('button').disabled).toBe(true);
});
