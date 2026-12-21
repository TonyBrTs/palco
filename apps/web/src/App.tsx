import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.js';
import { CatalogPage } from './pages/CatalogPage.js';
import { CheckoutPage } from './pages/CheckoutPage.js';
import { ShowtimeSeatPage } from './pages/ShowtimeSeatPage.js';
import { TicketLookupPage } from './pages/TicketLookupPage.js';
import { TicketPage } from './pages/TicketPage.js';

function NotFoundPage() {
  return (
    <Layout>
      <div className="mx-auto max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-8 text-center space-y-3">
        <p className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-[var(--accent-gold)]">
          404
        </p>
        <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
          Esta página no existe
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Revisa la dirección o regresa a la cartelera para elegir tu función.
        </p>
        <Link to="/" className="btn-primary inline-flex items-center mt-2 text-sm">
          Volver a cartelera
        </Link>
      </div>
    </Layout>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<CatalogPage />} />
        <Route path="/funcion/:showtimeId" element={<ShowtimeSeatPage />} />
        <Route path="/checkout/:showtimeId" element={<CheckoutPage />} />
        <Route path="/entrada" element={<TicketLookupPage />} />
        <Route path="/entrada/:code" element={<TicketPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
