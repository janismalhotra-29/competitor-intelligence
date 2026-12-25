import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOpenAiClient, getOpenAiModel } from './openai.js';

describe('openai settings', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses the default model unless OPENAI_MODEL is set', () => {
    vi.stubEnv('OPENAI_MODEL', '');
    expect(getOpenAiModel()).toBe('gpt-6-luna');

    vi.stubEnv('OPENAI_MODEL', 'another-model');
    expect(getOpenAiModel()).toBe('another-model');
  });

  it('creates a client only when an API key is set', () => {
    vi.stubEnv('OPENAI_API_KEY', '');
    expect(createOpenAiClient()).toBeNull();

    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    expect(createOpenAiClient()).not.toBeNull();
  });
});
