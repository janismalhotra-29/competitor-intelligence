import type { NextConfig } from 'next';

const isDemo = process.env.NEXT_PUBLIC_DEMO === '1';

const nextConfig: NextConfig = {
  // Always defined, so that normal builds can drop the demo code completely
  env: { NEXT_PUBLIC_DEMO: isDemo ? '1' : '0' },
  // The demo has no backend, so it can be built as plain files and hosted anywhere
  output: isDemo ? 'export' : undefined,
};

export default nextConfig;
