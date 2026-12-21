import { useId } from 'react';

export interface PosterTheme {
  bg1: string;
  bg2: string;
  backdropWash: string;
  accent: string;
  accentSoft: string;
  motif: 'beam' | 'rings' | 'rails' | 'waves' | 'strings';
}

export const POSTER_THEMES: Record<string, PosterTheme> = {
  'noche-de-proyeccion': {
    bg1: '#17120d',
    bg2: '#332312',
    backdropWash: 'rgba(224, 164, 75, 0.16)',
    accent: '#e0a44b',
    accentSoft: '#7a5223',
    motif: 'beam',
  },
  'horizonte-de-sal': {
    bg1: '#101620',
    bg2: '#203247',
    backdropWash: 'rgba(126, 166, 212, 0.17)',
    accent: '#d9c6a5',
    accentSoft: '#4f6d8a',
    motif: 'rings',
  },
  'la-ultima-estacion': {
    bg1: '#181115',
    bg2: '#331c24',
    backdropWash: 'rgba(217, 119, 98, 0.16)',
    accent: '#df836d',
    accentSoft: '#6d3540',
    motif: 'rails',
  },
  'ecos-del-pacifico': {
    bg1: '#0c181d',
    bg2: '#173842',
    backdropWash: 'rgba(110, 196, 180, 0.16)',
    accent: '#76ccbc',
    accentSoft: '#2e6a73',
    motif: 'waves',
  },
  'mecanica-del-silencio': {
    bg1: '#191412',
    bg2: '#342720',
    backdropWash: 'rgba(212, 154, 106, 0.16)',
    accent: '#daa070',
    accentSoft: '#6e503d',
    motif: 'strings',
  },
};

export function getPosterTheme(posterKey: string): PosterTheme {
  return POSTER_THEMES[posterKey] ?? POSTER_THEMES['noche-de-proyeccion'];
}

interface MoviePosterProps {
  posterKey: string;
  title: string;
  genre?: string;
  year?: number;
  rating?: string;
  className?: string;
}

export function MoviePoster({
  posterKey,
  title,
  genre,
  year,
  rating,
  className = '',
}: MoviePosterProps) {
  const uniqueId = useId();
  const theme = getPosterTheme(posterKey);
  const safeId = uniqueId.replace(/:/g, '');
  const gradId = `poster-grad-${posterKey}-${safeId}`;
  const glowId = `poster-glow-${posterKey}-${safeId}`;

  return (
    <div
      role="img"
      className={`relative overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-strong)]/70 bg-[var(--surface-1)] shadow-[var(--shadow-card)] select-none ${className}`}
      aria-label={`Afiche de ${title}`}
    >
      <svg viewBox="0 0 300 420" className="w-full h-full block" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0.85" y2="1">
            <stop offset="0%" stopColor={theme.bg1} />
            <stop offset="100%" stopColor={theme.bg2} />
          </linearGradient>
          <radialGradient id={glowId} cx="50%" cy="38%" r="55%">
            <stop offset="0%" stopColor={theme.accent} stopOpacity="0.24" />
            <stop offset="100%" stopColor={theme.bg1} stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="300" height="420" fill={`url(#${gradId})`} />
        <rect width="300" height="420" fill={`url(#${glowId})`} />

        {/* Editorial cinema print border & corner registration marks */}
        <rect
          x="14"
          y="14"
          width="272"
          height="392"
          fill="none"
          stroke={theme.accentSoft}
          strokeWidth="1"
          opacity="0.65"
        />
        <path
          d="M22 22h12M22 22v12M278 22h-12M278 22v12"
          stroke={theme.accent}
          strokeWidth="1.2"
          opacity="0.55"
        />

        {theme.motif === 'beam' && (
          <g>
            <polygon points="150,48 34,306 266,306" fill={theme.accent} opacity="0.14" />
            <polygon points="150,48 84,306 216,306" fill={theme.accent} opacity="0.2" />
            <circle cx="150" cy="76" r="24" fill="none" stroke={theme.accent} strokeWidth="2.2" />
            <circle cx="150" cy="76" r="7" fill={theme.accent} />
            <line x1="48" y1="292" x2="252" y2="292" stroke={theme.accent} strokeWidth="1.4" opacity="0.55" />
          </g>
        )}

        {theme.motif === 'rings' && (
          <g>
            <circle cx="150" cy="172" r="98" fill="none" stroke={theme.accentSoft} strokeWidth="1.4" />
            <circle cx="150" cy="172" r="68" fill="none" stroke={theme.accent} strokeWidth="2" opacity="0.72" />
            <circle cx="150" cy="172" r="36" fill={theme.accent} opacity="0.22" />
            <line x1="24" y1="246" x2="276" y2="246" stroke={theme.accent} strokeWidth="1.8" opacity="0.78" />
          </g>
        )}

        {theme.motif === 'rails' && (
          <g>
            <line x1="150" y1="74" x2="40" y2="312" stroke={theme.accent} strokeWidth="2.4" opacity="0.82" />
            <line x1="150" y1="74" x2="260" y2="312" stroke={theme.accent} strokeWidth="2.4" opacity="0.82" />
            <line x1="115" y1="150" x2="185" y2="150" stroke={theme.accentSoft} strokeWidth="2" />
            <line x1="95" y1="195" x2="205" y2="195" stroke={theme.accentSoft} strokeWidth="2.4" />
            <line x1="72" y1="248" x2="228" y2="248" stroke={theme.accentSoft} strokeWidth="2.8" />
            <circle cx="150" cy="74" r="10" fill={theme.accent} />
          </g>
        )}

        {theme.motif === 'waves' && (
          <g fill="none">
            <path d="M 24 188 Q 95 144 150 188 T 276 188" stroke={theme.accent} strokeWidth="2.4" opacity="0.85" />
            <path d="M 24 220 Q 95 176 150 220 T 276 220" stroke={theme.accent} strokeWidth="2" opacity="0.58" />
            <path d="M 24 252 Q 95 208 150 252 T 276 252" stroke={theme.accentSoft} strokeWidth="2" opacity="0.72" />
            <circle cx="206" cy="116" r="28" fill={theme.accent} opacity="0.22" stroke={theme.accent} strokeWidth="1.5" />
          </g>
        )}

        {theme.motif === 'strings' && (
          <g>
            <line x1="92" y1="44" x2="92" y2="290" stroke={theme.accent} strokeWidth="1.5" opacity="0.6" />
            <line x1="120" y1="44" x2="120" y2="290" stroke={theme.accent} strokeWidth="1.5" opacity="0.8" />
            <line x1="150" y1="44" x2="150" y2="290" stroke={theme.accent} strokeWidth="2" />
            <line x1="180" y1="44" x2="180" y2="290" stroke={theme.accent} strokeWidth="1.5" opacity="0.8" />
            <line x1="208" y1="44" x2="208" y2="290" stroke={theme.accent} strokeWidth="1.5" opacity="0.6" />
            <circle cx="150" cy="176" r="56" fill={theme.bg1} stroke={theme.accent} strokeWidth="2.4" />
            <circle cx="150" cy="176" r="18" fill="none" stroke={theme.accentSoft} strokeWidth="2" />
          </g>
        )}
      </svg>

      {rating && (
        <span className="absolute top-3 right-3 rounded-[var(--radius-sm)] bg-[#0a0b0e]/85 border border-white/15 px-2 py-0.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
          {rating}
        </span>
      )}

      <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#090a0d] via-[#090a0d]/90 to-transparent">
        {genre && (
          <p className="text-xs uppercase tracking-[0.12em] text-[var(--text-secondary)] mb-1">
            {genre}
            {year ? ` · ${year}` : ''}
          </p>
        )}
        <p className="font-display text-xl leading-tight font-semibold text-[var(--text-primary)]">
          {title}
        </p>
      </div>
    </div>
  );
}
