import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ELYA — личная CRM',
  description: 'Аутрич по когортам: поиск компаний, сообщения, звонки и воронка.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'ELYA', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' },
};
export const viewport: Viewport = { themeColor: '#120913', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

const themeScript = `try{var t=localStorage.getItem('elya_theme')||'dark';document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='dark'}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-theme="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>{children}</body>
    </html>
  );
}
