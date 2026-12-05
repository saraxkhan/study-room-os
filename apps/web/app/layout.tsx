import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Providers } from './providers';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
  title: {
    default: 'Study Room OS — study with friends, anywhere',
    template: '%s · Study Room OS',
  },
  description:
    "A virtual study room with a shared whiteboard, live notes, a synced Pomodoro timer, voice chat with focus mode, and AI-generated flashcards. Study with friends, even when you're not in the same city.",
  applicationName: 'Study Room OS',
  keywords: [
    'study room',
    'pomodoro',
    'study group',
    'flashcards',
    'spaced repetition',
    'whiteboard',
  ],
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Study Room OS',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'Study Room OS',
    description: "Study with friends, even when you're not in the same city.",
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: '#0a0a0f',
  colorScheme: 'dark light',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// Applied before paint to avoid a theme/accent flash.
const themeScript = `(()=>{try{var t=localStorage.getItem('sro-theme');var a=localStorage.getItem('sro-accent');document.documentElement.dataset.theme=(t==='light'||t==='warm')?t:'dark';if(a){document.documentElement.dataset.accent=a;}}catch(e){document.documentElement.dataset.theme='dark'}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${inter.variable} ${jetbrains.variable} min-h-dvh antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
