'use client';

import React from 'react';
import { toast } from '@xenon-kit/web';
import { Impact } from '@/components/ui/Impact';
import { Segmented } from '@/components/ui/Segmented';
import { useDigest } from '@/hooks/useDigest';
import { downloadMarkdown, errorMessage, formatDateTime } from '@/lib/format';

export function DigestView() {
  const { queries, mutations } = useDigest();
  const { days, digest, error, loading } = queries;

  const send = async () => {
    try {
      const result = await mutations.sendMutation();
      toast.success('Report sent', { description: result.message });
    } catch (err: unknown) {
      toast.error("Report wasn't sent", { description: errorMessage(err) });
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Weekly report</h1>
          <p className="lede">A short summary for your team. It is sent to Slack or Discord every Monday at 08:00, if you set that up in the alert settings.</p>
        </div>
        <div className="page-actions">
          <Segmented label="Period" value={days} onChange={mutations.setDays} options={[7, 14, 30].map((d) => ({ value: d, label: `${d} days` }))} />
          <button type="button" className="btn" disabled={!digest} onClick={() => digest && downloadMarkdown(`digest-${days}-days.md`, digest.markdownReport)}>
            Download
          </button>
          <button type="button" className="btn btn-primary" disabled={!digest || mutations.sending} onClick={send}>
            {mutations.sending ? 'Sending…' : 'Send now'}
          </button>
        </div>
      </div>

      {error ? (
        <p className="empty" role="alert">The report didn&apos;t load. Check that the backend is running, then reload the page.</p>
      ) : loading || !digest ? (
        <p className="empty" role="status">Preparing the report…</p>
      ) : (
        <article className="digest">
          <p className="digest-brief">{digest.executiveBrief}</p>

          {digest.highlights.length > 0 && (
            <section>
              <h2>What changed</h2>
              <ul className="digest-list">
                {digest.highlights.map((item) => (
                  <li key={item.id}>
                    <h3>
                      {item.competitorDomain}
                      <Impact level={item.significance} />
                    </h3>
                    <p>{item.summary}</p>
                    <p className="muted">{formatDateTime(item.detectedAt)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {digest.competitorBreakdown.length > 0 && (
            <section>
              <h2>By competitor</h2>
              <div className="table-scroll" tabIndex={0} role="region" aria-label="Changes by competitor">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Competitor</th>
                      <th scope="col" className="num">Changes</th>
                      <th scope="col" className="num">Big changes</th>
                      <th scope="col" className="num">Lowest price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {digest.competitorBreakdown.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">{row.domain}</th>
                        <td className="num">{row.changesCount}</td>
                        <td className="num">{row.highImpactCount}</td>
                        <td className="num">{row.lowestPrice}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </article>
      )}
    </>
  );
}
