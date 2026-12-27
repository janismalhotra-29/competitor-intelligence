export type Competitor = {
  id: string;
  url: string;
  createdAt: string;
};

export type Snapshot = {
  id: string;
  url: string;
  pageTitle: string | null;
  status: string;
  capturedAt: string;
  screenshotUrl?: string | null;
  metadata?: string | null;
};

export type AiSummary = {
  id: string;
  analysis: string;
  significance: string;
  createdAt: string;
};

export type Change = {
  id: string;
  oldSnapshotId?: string | null;
  newSnapshotId: string;
  hasChanges: boolean;
  diffSummary: string | null;
  detectedAt: string;
  aiSummary?: AiSummary | null;
};

export type Alert = {
  id: string;
  competitorId: string;
  changeId?: string | null;
  title: string;
  message: string;
  significance: string;
  isRead: boolean;
  createdAt: string;
  competitor?: Competitor;
};

export type DiffChunk = {
  value: string;
  added: boolean;
  removed: boolean;
};

export type SnapshotHeader = {
  id: string;
  capturedAt: string;
  pageTitle: string | null;
  url: string;
  screenshotUrl?: string | null;
};

export type VisualDiffMeta = {
  diffImageUrl: string;
  diffPercentage: number;
  diffPixels: number;
  totalPixels: number;
  width: number;
  height: number;
};

export type ChangeDiffResult = {
  changeId: string;
  competitorId: string;
  detectedAt: string;
  diffSummary: string | null;
  hasChanges: boolean;
  oldSnapshot: SnapshotHeader | null;
  newSnapshot: SnapshotHeader | null;
  diffChunks: DiffChunk[];
  aiSummary?: AiSummary | null;
  visualDiff?: VisualDiffMeta | null;
};

export type PricingPlan = {
  id: string;
  competitorId: string;
  snapshotId?: string | null;
  name: string;
  price: string;
  period?: string | null;
  features?: string | null;
  updatedAt: string;
};

/** All plans as they were on one date. */
export type PriceRecord = {
  recordedAt: string;
  plans: { name: string; price: string; period: string }[];
};

export type ExecutiveReport = {
  competitorId: string;
  competitorUrl: string;
  generatedAt: string;
  reportMarkdown: string;
};

export type CompetitorBenchmarkSummary = {
  id: string;
  url: string;
  domain: string;
  headline: string;
  velocity: 'HIGH' | 'MODERATE' | 'LOW';
  totalChanges: number;
  totalSnapshots: number;
  lastChecked: string | null;
  pricingTiers: {
    name: string;
    price: string | null;
    period: string | null;
    features: string[];
  }[];
};

export type FeatureMatrixItem = {
  feature: string;
  availability: Record<string, boolean>;
};

export type BattlecardPayload = {
  generatedAt: string;
  totalCompetitors: number;
  mostActiveCompetitor: string;
  lowestEntryPrice: string;
  totalTrackedFeatures: number;
  competitors: CompetitorBenchmarkSummary[];
  featureMatrix: FeatureMatrixItem[];
  strategicSummary: string;
  markdownReport: string;
};

export type WebhookConfig = {
  slackWebhookUrl: string;
  discordWebhookUrl: string;
  minSeverity: 'HIGH' | 'MEDIUM' | 'LOW';
  slackEnabled: boolean;
  discordEnabled: boolean;
};

export type TestWebhookResult = {
  success: boolean;
  provider: string;
  message: string;
  timestamp: string;
};

export type DigestHighlight = {
  id: string;
  competitorDomain: string;
  competitorUrl: string;
  significance: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE' | 'UNKNOWN';
  summary: string;
  diffSummary: string | null;
  detectedAt: string;
};

export type DigestCompetitorBreakdown = {
  id: string;
  domain: string;
  url: string;
  changesCount: number;
  highImpactCount: number;
  latestHeadline: string;
  pricingCount: number;
  lowestPrice: string;
};

export type ExecutiveDigestPayload = {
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
};



/** Your own company, which the competitors are compared with. All empty until it is filled in. */
export type OwnCompany = {
  name: string;
  /** What the cheapest paid plan costs a month, such as "$12" */
  price: string;
  features: string[];
};

export type WatchWord = {
  id: string;
  word: string;
  createdAt: string;
};
