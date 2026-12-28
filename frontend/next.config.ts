import type { NextConfig } from 'next';

const isDemo = process.env.NEXT_PUBLIC_DEMO === '1';

const nextConfig: NextConfig = {
  // Otherwise `next dev` writes its own AGENTS.md here on every start
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Always defined, so that normal builds can drop the demo code completely
  env: { NEXT_PUBLIC_DEMO: isDemo ? '1' : '0' },
  // The demo has no backend, so it can be built as plain files and hosted anywhere
  output: isDemo ? 'export' : undefined,
  // GitHub Pages serves the demo from a folder, such as /competitor-intelligence
  basePath: (isDemo && process.env.DEMO_BASE_PATH) || undefined,
};

export default nextConfig;
