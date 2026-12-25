const LABELS: Record<string, string> = { HIGH: 'High impact', MEDIUM: 'Medium impact', LOW: 'Low impact', NONE: 'No impact' };

export function Impact({ level }: { level?: string | null }) {
  const key = (level ?? '').toUpperCase();
  if (!LABELS[key]) return null;
  return <span className={`impact impact-${key.toLowerCase()}`}>{LABELS[key]}</span>;
}
