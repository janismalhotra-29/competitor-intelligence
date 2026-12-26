import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Competitor, PricingPlan } from '@/types';
import { HeadToHead } from './HeadToHead';

const competitor = (id: string, createdAt: string): Competitor => ({ id, url: `https://${id}.example`, createdAt });
const plan = (competitorId: string, price: string, features: string[] = []): PricingPlan => ({
  id: `${competitorId}-${price}`,
  competitorId,
  name: 'Pro',
  price,
  period: 'monthly',
  features: JSON.stringify(features),
  updatedAt: '',
});

const competitors = [competitor('acme', '2026-01-01'), competitor('birch', '2026-01-02'), competitor('cedar', '2026-01-03')];
const pricingMap = {
  acme: [plan('acme', '$20', ['Boards', 'SSO'])],
  birch: [plan('birch', '$12', ['Boards'])],
  cedar: [plan('cedar', '₹900')],
};
const show = () => render(<HeadToHead competitors={competitors} changesMap={{}} pricingMap={pricingMap} now={Date.now()} />);

describe('HeadToHead', () => {
  it('sums up who is cheaper and who offers more', () => {
    show();
    expect(screen.getByText('birch.example is $8 a month cheaper to start. acme.example lists 2 features, against 1.')).toBeTruthy();
  });

  it('does not compare prices in different currencies', async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText('Second competitor'), 'cedar');
    expect(screen.getByText('₹900')).toBeTruthy();
    expect(screen.queryByText(/cheaper/)).toBeNull();
  });

  it('swaps the sides when both would be the same', async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText('Second competitor'), 'acme');
    expect(screen.getByLabelText<HTMLSelectElement>('First competitor').value).toBe('birch');
  });
});
