import { Fira_Code, Fira_Sans } from 'next/font/google';
import { AuthProvider } from '../components/AuthContext';
import { ThemeProvider } from '../components/ThemeContext';
import './globals.css';

const sans = Fira_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap'
});

const mono = Fira_Code({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap'
});

export const metadata = {
  title: 'Devora — Activity-First Coding Consistency & Accountability',
  description:
    'Privacy-first developer consistency tracker with daily coding streaks, friend accountability, language analytics, and contextual coding drills.'
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('devora_theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${sans.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased selection:bg-indigo-500/25 selection:text-indigo-200">
        <div className="dv-dot-backdrop" aria-hidden="true" />
        <ThemeProvider>
          <AuthProvider>
            <div className="relative z-10">{children}</div>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
