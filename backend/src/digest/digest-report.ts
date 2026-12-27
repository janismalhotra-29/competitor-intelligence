export interface DigestHighlight {
  id: string;
  competitorDomain: string;
  competitorUrl: string;
  significance: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE' | 'UNKNOWN';
  summary: string;
  diffSummary: string | null;
  detectedAt: string;
}

export interface DigestCompetitorBreakdown {
  id: string;
  domain: string;
  url: string;
  changesCount: number;
  highImpactCount: number;
  latestHeadline: string;
  pricingCount: number;
  lowestPrice: string;
}

export interface ExecutiveDigestPayload {
  generatedAt: string;
  periodDays: number;
  periodStart: string;
  periodEnd: string;
  totalCompetitors: number;
  totalChangesInPeriod: number;
  highImpactCount: number;
  mediumImpactCount: number;
  lowImpactCount: number;
  totalPricingTiers: number;
  topMover: string;
  executiveBrief: string;
  highlights: DigestHighlight[];
  competitorBreakdown: DigestCompetitorBreakdown[];
  markdownReport: string;
}

export function buildDigestReport(data: Omit<ExecutiveDigestPayload, 'markdownReport'>): string {
  const dateLabel = new Date(data.generatedAt).toLocaleString();
  const lines: string[] = [];

  lines.push(`# 📑 ${data.periodDays}-Day Executive Competitive Digest`);
  lines.push(`*Generated on: ${dateLabel}*`);
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('## 1. Executive Brief');
  lines.push(`> ${data.executiveBrief}`);
  lines.push('');
  lines.push('## 2. Period Scorecard');
  lines.push(`- **Monitored Competitors:** ${data.totalCompetitors}`);
  lines.push(`- **Total Changes Detected:** ${data.totalChangesInPeriod}`);
  lines.push(`- **High-Impact Shifts:** ${data.highImpactCount}`);
  lines.push(`- **Medium-Impact Shifts:** ${data.mediumImpactCount}`);
  lines.push(`- **Top Mover:** ${data.topMover}`);
  lines.push(`- **Pricing Tiers Tracked:** ${data.totalPricingTiers}`);
  lines.push('');
  lines.push('## 3. Key Competitive Highlights');
  if (data.highlights.length === 0) {
    lines.push('*No significant changes recorded in this period.*');
  } else {
    for (const h of data.highlights) {
      lines.push(
        `- **[${h.significance}] ${h.competitorDomain}** (${new Date(h.detectedAt).toLocaleDateString()}): ${h.summary}`,
      );
    }
  }
  lines.push('');
  lines.push('## 4. Competitor Breakdown');
  lines.push('| Domain | Changes | High Impact | Pricing Tiers | Entry Price | Latest Headline |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
  for (const c of data.competitorBreakdown) {
    lines.push(
      `| ${c.domain} | ${c.changesCount} | ${c.highImpactCount} | ${c.pricingCount} | ${c.lowestPrice} | ${c.latestHeadline} |`,
    );
  }
  lines.push('');
  lines.push('---');
  lines.push('*Generated automatically by Competitor Intelligence Platform*');

  return lines.join('\n');
}
