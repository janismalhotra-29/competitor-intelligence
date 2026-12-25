import OpenAI from 'openai';

const DEFAULT_MODEL = 'gpt-6-luna';

/** Read when needed, so the model can be changed in .env without touching code. */
export function getOpenAiModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

/** Returns null when no API key is set; callers then use their non-AI fallback. */
export function createOpenAiClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  return apiKey ? new OpenAI({ apiKey }) : null;
}
