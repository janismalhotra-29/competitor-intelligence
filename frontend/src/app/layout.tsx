import type { Metadata } from 'next';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/besley/wght.css';
import '@xenon-kit/web/styles.css';
import './globals.css';
import { ClientProviders } from '@/components/providers/ClientProviders';
import { THEME_KEY } from '@/lib/theme';

export const metadata: Metadata = {
  title: 'Competitor Intelligence',
  description: "Watches competitors' public web pages and shows what changed.",
};

// Runs before the first paint so a dark-theme visitor never sees a light flash
const themeScript = `(function(){var t;try{t=localStorage.getItem('${THEME_KEY}')}catch(e){}
document.documentElement.dataset.theme=t==='dark'?'dark':'light'})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <ClientProviders>{children}</ClientProviders>
      </body>
    </html>
  );
}
