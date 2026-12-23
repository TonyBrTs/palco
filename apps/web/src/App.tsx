import { useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout.js';
import { Card } from './components/ui/index.js';
import { PreferencesProvider } from './lib/preferences.js';
import { AdminPage } from './pages/AdminPage.js';
import { CatalogPage } from './pages/CatalogPage.js';
import { CheckoutPage } from './pages/CheckoutPage.js';
import { InfoPage } from './pages/InfoPage.js';
import { ShowtimeSeatPage } from './pages/ShowtimeSeatPage.js';
import { TicketLookupPage } from './pages/TicketLookupPage.js';
import { TicketPage } from './pages/TicketPage.js';

function RouteScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
}

function NotFoundPage() {
  return (
    <Layout>
      <Card variant="elevated" className="mx-auto max-w-lg text-center py-10 space-y-4">
        <p className="font-mono-tabular text-sm uppercase tracking-[0.16em] text-[var(--accent-gold)]">
          Error 404
        </p>
        <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
          Esta página no existe
        </h1>
        <p className="text-[15px] text-[var(--text-secondary)]">
          Revisa la dirección o regresa a la cartelera para elegir tu función y escoger asientos en 3D.
        </p>
        <div className="pt-2">
          <Link to="/" className="btn-primary inline-flex items-center">
            Volver a cartelera
          </Link>
        </div>
      </Card>
    </Layout>
  );
}

export function App() {
  return (
    <PreferencesProvider>
      <BrowserRouter>
        <RouteScrollManager />
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/funcion/:showtimeId" element={<ShowtimeSeatPage />} />
          <Route path="/checkout/:showtimeId" element={<CheckoutPage />} />
          <Route path="/entrada" element={<TicketLookupPage />} />
          <Route path="/entrada/:code" element={<TicketPage />} />
          <Route path="/info/:slug" element={<InfoPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </PreferencesProvider>
  );
}
