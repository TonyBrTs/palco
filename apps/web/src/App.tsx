import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.js';
import { CatalogPage } from './pages/CatalogPage.js';
import { ShowtimeSeatPage } from './pages/ShowtimeSeatPage.js';

function PlaceholderRoute({ title }: { title: string }) {
  return (
    <Layout>
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-8 text-center">
        <h1 className="font-display text-2xl font-semibold">{title}</h1>
        <Link to="/" className="btn-secondary inline-flex items-center mt-4 text-sm">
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
        <Route path="/checkout/:showtimeId" element={<PlaceholderRoute title="Resumen y pago" />} />
        <Route path="/entrada" element={<PlaceholderRoute title="Buscar entrada" />} />
        <Route path="/entrada/:code" element={<PlaceholderRoute title="Entrada digital" />} />
        <Route path="*" element={<PlaceholderRoute title="Página no encontrada" />} />
      </Routes>
    </BrowserRouter>
  );
}
