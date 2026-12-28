import { Fira_Code, Fira_Sans } from 'next/font/google';
import { AuthProvider } from '../components/AuthContext';
import './globals.css';

const sans = Fira_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap'
});

const mono = Fira_Code({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap'
});

export const metadata = {
  title: 'Devora — Activity-First Coding Consistency & Accountability',
  description:
    'Privacy-first developer consistency tracker with daily coding streaks, friend accountability, language analytics, and contextual coding drills.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-screen bg-[#06090F] text-[#F1F5F9] antialiased selection:bg-sky-500/25 selection:text-sky-100">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
