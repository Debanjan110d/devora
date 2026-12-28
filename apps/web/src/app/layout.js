import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/fira-code';
import { AuthProvider } from '../components/AuthContext';
import { ThemeProvider } from '../components/ThemeContext';
import './globals.css';

export const metadata = {
  title: 'Devora — Code. Grow. Repeat.',
  description:
    'Open-source, activity-first developer consistency tracker with daily coding streaks, friend quests, Android & VS Code companions, and hardened security.'
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('devora_theme');if(t!=='light'&&t!=='dark'){t='light';}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='light';}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased selection:bg-amber-500/25">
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
