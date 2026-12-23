import { useEffect, useRef, useState } from 'react';
import { adminApi, type AdminOverviewResponse } from '../../lib/api.js';
import { frameElementInView } from '../../lib/scrollFrame.js';
import { Dropdown } from '../ui/index.js';

interface CreateShowtimeFormProps {
  adminKey: string;
  movies: AdminOverviewResponse['movies'];
  halls: AdminOverviewResponse['halls'];
  onCreated: () => void;
  onCancel: () => void;
}

export function CreateShowtimeForm({
  adminKey,
  movies,
  halls,
  onCreated,
  onCancel,
}: CreateShowtimeFormProps) {
  const defaultTomorrow = () => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}T19:30`;
  };

  const formRef = useRef<HTMLFormElement>(null);
  const [movieId, setMovieId] = useState<number>(movies[0]?.id ?? 0);
  const [hallId, setHallId] = useState<number>(halls[0]?.id ?? 0);
  const [dateTimeLocal, setDateTimeLocal] = useState<string>(defaultTomorrow);
  const [format, setFormat] = useState<'2D' | '3D' | 'IMAX'>('2D');
  const [basePriceCrc, setBasePriceCrc] = useState<string>('4200');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    frameElementInView(formRef.current, { mode: 'ensure' });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPrice = Number(basePriceCrc);
    if (!Number.isInteger(parsedPrice) || parsedPrice < 1000) {
      setError('Ingresa una tarifa entera en colones (mínimo ₡1,000).');
      return;
    }

    // Interpret chosen date/time in Costa Rica local time (UTC-6)
    const startsAtIso = new Date(`${dateTimeLocal}:00-06:00`).toISOString();
    if (Number.isNaN(Date.parse(startsAtIso))) {
      setError('Selecciona una fecha y hora válidas.');
      return;
    }

    setSubmitting(true);
    try {
      await adminApi.createShowtime(adminKey, {
        movieId,
        hallId,
        startsAt: startsAtIso,
        format,
        basePriceCrc: parsedPrice,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos programar la función.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      ref={formRef}
      onSubmit={(e) => void handleSubmit(e)}
      className="palco-step-enter rounded-[var(--radius-sm)] border border-[var(--vermilion)]/70 bg-[var(--carbon)] p-5 sm:p-6 space-y-5"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--on-dark-border)] pb-3.5">
        <div>
          <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[var(--vermilion-on-dark)]">
            Programación
          </p>
          <h3 className="font-display text-[20px] text-[var(--paper)] mt-0.5">
            Programar nueva función
          </h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cerrar formulario de función"
          className="min-h-[44px] min-w-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)] hover:border-[var(--vermilion)] cursor-pointer"
        >
          ✕
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <span id="admin-st-movie-label" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Película
          </span>
          <Dropdown
            id="admin-st-movie"
            ariaLabelledBy="admin-st-movie-label"
            tone="elevated"
            value={String(movieId)}
            onChange={(val) => setMovieId(Number(val))}
            options={movies.map((m) => ({
              value: String(m.id),
              label: m.title,
              meta: `${m.durationMinutes} min`,
            }))}
          />
        </div>

        <div>
          <span id="admin-st-hall-label" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Sala
          </span>
          <Dropdown
            id="admin-st-hall"
            ariaLabelledBy="admin-st-hall-label"
            tone="elevated"
            value={String(hallId)}
            onChange={(val) => setHallId(Number(val))}
            options={halls.map((h) => ({
              value: String(h.id),
              label: h.name,
              meta: `${h.totalSeats} butacas`,
            }))}
          />
        </div>

        <div>
          <label htmlFor="admin-st-date" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Fecha y hora (CR)
          </label>
          <input
            id="admin-st-date"
            type="datetime-local"
            required
            value={dateTimeLocal}
            onChange={(e) => setDateTimeLocal(e.target.value)}
            className="w-full min-h-[46px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] px-3 font-mono-tabular text-[14px] text-[var(--paper)]"
          />
        </div>

        <div>
          <span id="admin-st-format-label" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Formato
          </span>
          <Dropdown
            id="admin-st-format"
            ariaLabelledBy="admin-st-format-label"
            tone="elevated"
            value={format}
            onChange={(val) => setFormat(val as '2D' | '3D' | 'IMAX')}
            options={[
              { value: '2D', label: '2D', meta: 'Estándar' },
              { value: '3D', label: '3D', meta: 'Estereoscópico' },
              { value: 'IMAX', label: 'IMAX', meta: 'Gran Formato' },
            ]}
          />
        </div>

        <div>
          <label htmlFor="admin-st-price" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Tarifa base (CRC)
          </label>
          <input
            id="admin-st-price"
            type="number"
            min={1000}
            max={50000}
            step={100}
            required
            value={basePriceCrc}
            onChange={(e) => setBasePriceCrc(e.target.value)}
            className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] px-3 font-mono-tabular text-[14px] text-[var(--paper)]"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-3.5 py-2.5 text-[13px] text-[var(--paper)]"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="btn-secondary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em]"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="btn-primary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em]"
        >
          {submitting ? 'Guardando...' : 'Guardar función'}
        </button>
      </div>
    </form>
  );
}

interface CreateMovieFormProps {
  adminKey: string;
  onCreated: () => void;
  onCancel: () => void;
}

export function CreateMovieForm({ adminKey, onCreated, onCancel }: CreateMovieFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('Drama');
  const [rating, setRating] = useState('TP');
  const [durationMinutes, setDurationMinutes] = useState('118');
  const [language, setLanguage] = useState('Subtitulada');
  const [releaseYear, setReleaseYear] = useState(String(new Date().getFullYear()));
  const [inkColor, setInkColor] = useState('#C64B35');
  const [synopsis, setSynopsis] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    frameElementInView(formRef.current, { mode: 'ensure' });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await adminApi.createMovie(adminKey, {
        title,
        synopsis,
        genre,
        rating,
        durationMinutes: Number(durationMinutes),
        language,
        releaseYear: Number(releaseYear),
        inkColor,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos agregar la película.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      ref={formRef}
      onSubmit={(e) => void handleSubmit(e)}
      className="palco-step-enter rounded-[var(--radius-sm)] border border-[var(--vermilion)]/70 bg-[var(--carbon)] p-5 sm:p-6 space-y-5"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--on-dark-border)] pb-3.5">
        <div>
          <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[var(--vermilion-on-dark)]">
            Cartelera
          </p>
          <h3 className="font-display text-[20px] text-[var(--paper)] mt-0.5">
            Agregar nueva película
          </h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cerrar formulario de película"
          className="min-h-[44px] min-w-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)] hover:border-[var(--vermilion)] cursor-pointer"
        >
          ✕
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="sm:col-span-2 lg:col-span-2">
          <label htmlFor="admin-mv-title" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Título
          </label>
          <input
            id="admin-mv-title"
            type="text"
            required
            placeholder="Ej. Luz de Medianoche"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] px-3.5 text-[14px] text-[var(--paper)]"
          />
        </div>

        <div>
          <label htmlFor="admin-mv-genre" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Género
          </label>
          <input
            id="admin-mv-genre"
            type="text"
            required
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] px-3.5 text-[14px] text-[var(--paper)]"
          />
        </div>

        <div>
          <span id="admin-mv-rating-label" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Clasificación
          </span>
          <Dropdown
            id="admin-mv-rating"
            ariaLabelledBy="admin-mv-rating-label"
            tone="elevated"
            value={rating}
            onChange={setRating}
            options={[
              { value: 'TP', label: 'TP', meta: 'Todo público' },
              { value: 'M12', label: 'M12', meta: 'Mayores de 12' },
              { value: 'M15', label: 'M15', meta: 'Mayores de 15' },
              { value: 'M18', label: 'M18', meta: 'Mayores de 18' },
            ]}
          />
        </div>

        <div>
          <label htmlFor="admin-mv-duration" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Duración (min)
          </label>
          <input
            id="admin-mv-duration"
            type="number"
            min={30}
            max={360}
            required
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
            className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] px-3 font-mono-tabular text-[14px] text-[var(--paper)]"
          />
        </div>

        <div>
          <label htmlFor="admin-mv-lang" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Idioma
          </label>
          <input
            id="admin-mv-lang"
            type="text"
            required
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] px-3 text-[14px] text-[var(--paper)]"
          />
        </div>

        <div>
          <label htmlFor="admin-mv-year" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Año
          </label>
          <input
            id="admin-mv-year"
            type="number"
            min={1920}
            max={2035}
            required
            value={releaseYear}
            onChange={(e) => setReleaseYear(e.target.value)}
            className="w-full min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] px-3 font-mono-tabular text-[14px] text-[var(--paper)]"
          />
        </div>

        <div>
          <label htmlFor="admin-mv-ink" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Color de afiche tipográfico
          </label>
          <div className="flex items-center gap-2">
            <input
              id="admin-mv-ink"
              type="color"
              value={inkColor}
              onChange={(e) => setInkColor(e.target.value)}
              className="h-11 w-14 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] p-1 cursor-pointer"
            />
            <span className="font-mono-tabular text-[13px] text-[var(--on-dark-secondary)]">
              {inkColor.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="sm:col-span-2 lg:col-span-3">
          <label htmlFor="admin-mv-synopsis" className="block text-[13px] font-medium text-[var(--paper)] mb-1.5">
            Sinopsis
          </label>
          <textarea
            id="admin-mv-synopsis"
            rows={3}
            required
            placeholder="Describe la historia en dos o tres líneas claras..."
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
            className="w-full rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] px-3.5 py-2.5 text-[14px] text-[var(--paper)]"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius-sm)] border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-3.5 py-2.5 text-[13px] text-[var(--paper)]"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="btn-secondary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em]"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="btn-primary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em]"
        >
          {submitting ? 'Guardando...' : 'Agregar película'}
        </button>
      </div>
    </form>
  );
}
