import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout.js';
import { api } from '../lib/api.js';

export function TicketLookupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialCode = (searchParams.get('code') ?? '').trim().toUpperCase();
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(initialCode);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCode) {
      emailInputRef.current?.focus();
    }
  }, [initialCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedCode = code.trim().toUpperCase();
    const normalizedEmail = email.trim();

    if (!/^PLC-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(normalizedCode)) {
      setError('Ingresa un código válido con el formato PLC-XXXXXX.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Ingresa el correo electrónico con el que compraste la entrada.');
      return;
    }

    setLoading(true);
    try {
      const result = await api.lookupReservation(normalizedCode, normalizedEmail);
      navigate(`/entrada/${result.code}?t=${encodeURIComponent(result.accessToken)}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No encontramos una entrada con ese código y correo.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout>
      <div className="mx-auto max-w-lg py-4">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 sm:p-8 space-y-5">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-[var(--vermilion-on-dark)] font-medium mb-1">
              Recuperar boleto
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
              Buscar mi entrada digital
            </h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Ingresa tu código de reserva y el correo electrónico del comprador para abrir tu pase con código QR.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="lookup-code" className="block text-sm font-medium text-[var(--text-primary)] mb-1.5">
                Código de reserva
              </label>
              <input
                id="lookup-code"
                type="text"
                required
                placeholder="Ej. PLC-7K3M9Q"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 font-mono-tabular text-sm uppercase text-[var(--text-primary)] placeholder:text-[var(--on-dark-muted)]"
              />
            </div>

            <div>
              <label htmlFor="lookup-email" className="block text-sm font-medium text-[var(--text-primary)] mb-1.5">
                Correo electrónico
              </label>
              <input
                ref={emailInputRef}
                id="lookup-email"
                type="email"
                required
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--on-dark-muted)]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[2px] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-3 text-sm text-[var(--status-error)]"
              >
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full text-sm">
              {loading ? 'Buscando entrada...' : 'Ver entrada digital'}
            </button>
          </form>
        </div>
      </div>
    </Layout>
  );
}
