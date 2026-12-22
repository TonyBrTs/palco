import { useState, type ReactNode } from 'react';
import { Footer } from './layout/Footer.js';
import { Header } from './layout/Header.js';
import { MobileMenu } from './layout/MobileMenu.js';

interface LayoutProps {
  children: ReactNode;
  wide?: boolean;
  flushTop?: boolean;
  fullBleed?: boolean;
  theme?: 'vestibulo' | 'sala';
}

export function Layout({
  children,
  wide = false,
  flushTop = false,
  fullBleed = false,
  theme = 'vestibulo',
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isSala = theme === 'sala';

  return (
    <div
      className={`min-h-screen flex flex-col bg-[var(--bg-base)] text-[var(--text-primary)] ${
        isSala ? 'theme-sala' : ''
      }`}
    >
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      <Header
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
        onCloseMobileMenu={() => setMobileMenuOpen(false)}
      />

      <MobileMenu open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

      <main
        id="main-content"
        className={
          fullBleed
            ? 'flex-1 w-full'
            : `flex-1 w-full mx-auto px-5 sm:px-8 lg:px-12 ${
                flushTop ? 'pt-0 pb-12' : 'py-8 sm:py-12'
              } ${wide ? 'max-w-[1440px]' : 'max-w-7xl'}`
        }
      >
        {children}
      </main>

      <Footer />
    </div>
  );
}
