const LABELS: Record<string, string> = { HIGH: 'Big change', MEDIUM: 'Medium change', LOW: 'Small change', NONE: 'No real change' };

export function Impact({ level }: { level?: string | null }) {
  const key = (level ?? '').toUpperCase();
  if (!LABELS[key]) return null;
  return <span className={`impact impact-${key.toLowerCase()}`}>{LABELS[key]}</span>;
}
