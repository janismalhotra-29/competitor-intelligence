export interface CompetitorBenchmarkSummary {
  id: string;
  url: string;
  domain: string;
  headline: string;
  velocity: 'HIGH' | 'MODERATE' | 'LOW';
  totalChanges: number;
  totalSnapshots: number;
  lastChecked: Date | null;
  pricingTiers: {
    name: string;
    price: string | null;
    period: string | null;
    features: string[];
  }[];
}

export interface FeatureMatrixItem {
  feature: string;
  availability: Record<string, boolean>; // domain -> boolean
}

export interface BattlecardPayload {
  generatedAt: string;
  totalCompetitors: number;
  mostActiveCompetitor: string;
  lowestEntryPrice: string;
  totalTrackedFeatures: number;
  competitors: CompetitorBenchmarkSummary[];
  featureMatrix: FeatureMatrixItem[];
  strategicSummary: string;
  markdownReport: string;
}

export function buildBattlecardReport(data: Omit<BattlecardPayload, 'markdownReport'>): string {
  const domains = data.competitors.map((c) => c.domain);

  let matrixHeader = `| Feature Capability | ${domains.join(' | ')} |\n`;
  matrixHeader += `| :--- | ${domains.map(() => ':---:').join(' | ')} |\n`;

  let matrixRows = '';
  data.featureMatrix.forEach((item) => {
    const checks = domains.map((d) => (item.availability[d] ? '✅ Yes' : '—')).join(' | ');
    matrixRows += `| **${item.feature}** | ${checks} |\n`;
  });

  let compRows = '';
  data.competitors.forEach((c) => {
    const pricingStr =
      c.pricingTiers.length > 0
        ? c.pricingTiers.map((p) => `${p.name} (${p.price || 'Free'})`).join(', ')
        : 'Standard / Not Listed';
    compRows += `| [${c.domain}](${c.url}) | **${c.velocity}** | ${c.totalChanges} | ${c.totalSnapshots} | ${pricingStr} |\n`;
  });

  return `# Executive Competitive Battlecard & Benchmarking Report
*Generated on: ${new Date(data.generatedAt).toLocaleString()}*

---

## 1. Executive Market Summary
> ${data.strategicSummary}

---

## 2. Competitive Landscape & Velocity Index
| Competitor Domain | Activity Velocity | Updates Detected | Viewport Snapshots | Pricing Model |
| :--- | :---: | :---: | :---: | :--- |
${compRows}
---

## 3. Cross-Competitor Capability & Feature Matrix
${matrixHeader}${matrixRows}
---

## 4. Key Takeaways
- **Most active competitor:** ${data.mostActiveCompetitor}
- **Lowest entry price:** ${data.lowestEntryPrice}
`;
}
