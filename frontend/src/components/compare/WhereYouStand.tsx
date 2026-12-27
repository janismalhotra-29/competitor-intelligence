import { competitorHref } from '@/hooks/useView';
import { formatMoney, competitorColors } from '@/lib/insights';
import { missingFeatures, priceStanding } from '@/lib/standing';
import type { BattlecardPayload, Competitor, OwnCompany, PricingPlan } from '@/types';

interface WhereYouStandProps {
  company: OwnCompany;
  competitors: Competitor[];
  pricingMap: Record<string, PricingPlan[]>;
  featureMatrix: BattlecardPayload['featureMatrix'];
  onEdit: () => void;
}

const MOST_FEATURES = 5;

export function WhereYouStand({ company, competitors, pricingMap, featureMatrix, onEdit }: WhereYouStandProps) {
  if (!company.name) {
    return (
      <section className="stand stand-empty" aria-labelledby="stand-title">
        <div>
          <h2 id="stand-title">Where do you stand?</h2>
          <p>Add your own company and its price, and see it next to your competitors.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onEdit}>
          Add your company
        </button>
      </section>
    );
  }

  const standing = priceStanding(company, competitors, pricingMap);
  const colors = competitorColors(competitors);
  const highest = Math.max(1, ...(standing?.rows ?? []).map((r) => r.money.amount));
  const missing = missingFeatures(company, featureMatrix);
  const own = standing?.rows.find((r) => r.isOwn)?.money.amount ?? 0;

  const gap = (amount: number, currency: string) => {
    if (amount === own) return 'Same price';
    return `${formatMoney({ currency, amount: Math.abs(amount - own) })} ${amount < own ? 'less' : 'more'} than you`;
  };

  return (
    <section className="stand" aria-labelledby="stand-title">
      <div className="stand-head">
        <h2 id="stand-title">Where you stand</h2>
        <button type="button" className="btn" onClick={onEdit}>
          Edit your company
        </button>
      </div>
      <p className="stand-verdict">{standing?.verdict ?? 'Add your price to see who is cheaper than you.'}</p>

      <div className="stand-body">
        {standing && (
          <ol className="stand-prices" aria-label="Cheapest paid plan of each company, per month">
            {standing.rows.map((row) => (
              <li key={row.id} className={row.isOwn ? 'is-own' : undefined}>
                {row.isOwn ? <span>{row.name} (you)</span> : <a href={competitorHref(row.id)}>{row.name}</a>}
                <span className="stand-track" aria-hidden="true">
                  <span style={{ width: `${(row.money.amount / highest) * 100}%`, background: row.isOwn ? 'var(--you)' : colors[row.id] }} />
                </span>
                <b>{formatMoney(row.money)}</b>
                <span className="muted">{row.isOwn ? 'Your price' : gap(row.money.amount, row.money.currency)}</span>
              </li>
            ))}
          </ol>
        )}
        {featureMatrix.length > 0 && (
          <div>
            <h3>{missing.length > 0 ? 'They list it, you don’t' : 'You list everything they do'}</h3>
            {missing.length > 0 && (
              <ul className="stand-missing">
                {missing.slice(0, MOST_FEATURES).map(({ feature, count }) => (
                  <li key={feature}>
                    {feature}
                    <span className="muted">
                      {count} of {competitors.length} competitors
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="muted">
              {missing.length > MOST_FEATURES && `And ${missing.length - MOST_FEATURES} more. `}
              Tick what you offer in the table below.
            </p>
          </div>
        )}
      </div>
      {standing && standing.left.length > 0 && <p className="muted">Left out, because no price in the same currency was found: {standing.left.join(', ')}.</p>}
    </section>
  );
}
