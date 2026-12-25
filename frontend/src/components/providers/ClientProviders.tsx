'use client';

import React from 'react';
import { XenonProvider, ToastProvider } from '@xenon-kit/web';
import { useTheme } from '@/hooks/useTheme';

export function ClientProviders({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();

  return (
    <XenonProvider theme={theme} defaultAccent="blue" defaultRadius={1}>
      {/* @ts-expect-error Xenon ToastProvider typings omit children in d.ts but implementation wraps them */}
      <ToastProvider placement="bottom-center" maxToasts={3}>
        {children}
      </ToastProvider>
    </XenonProvider>
  );
}
