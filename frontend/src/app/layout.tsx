import type { Metadata } from 'next';
import '@fontsource-variable/archivo/wdth.css';
import '@xenon-kit/web/styles.css';
import './globals.css';
import { ClientProviders } from '@/components/providers/ClientProviders';
import { THEME_KEY } from '@/lib/theme';

export const metadata: Metadata = {
  title: 'Competitor Intelligence',
  description: "Watches competitors' public web pages and shows what changed.",
  // Chats and social networks show opengraph-image.jpg beside a link, and need its full address
  metadataBase: process.env.DEMO_URL ? new URL(process.env.DEMO_URL) : undefined,
  openGraph: { type: 'website', title: 'Competitor Intelligence', description: 'See in 20 seconds what your competitors changed.' },
  twitter: { card: 'summary_large_image' },
};

// Runs before the first paint so nobody sees the other theme flash by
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
