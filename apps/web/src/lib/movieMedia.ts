export interface MovieMediaAsset {
  heroImage: string;
  posterImage: string;
  heroPosition?: string;
}

const KNOWN_MOVIE_KEYS = new Set([
  'noche-de-proyeccion',
  'horizonte-de-sal',
  'la-ultima-estacion',
  'ecos-del-pacifico',
  'mecanica-del-silencio',
]);

const HERO_POSITIONS: Record<string, string> = {
  'noche-de-proyeccion': 'center 35%',
  'horizonte-de-sal': 'center 42%',
  'la-ultima-estacion': 'center 38%',
  'ecos-del-pacifico': 'center 45%',
  'mecanica-del-silencio': 'center 40%',
};

export function getMovieMedia(posterKey: string): MovieMediaAsset | null {
  if (!KNOWN_MOVIE_KEYS.has(posterKey)) return null;
  return {
    heroImage: `/images/hero/${posterKey}.jpg`,
    posterImage: `/images/posters/${posterKey}.jpg`,
    heroPosition: HERO_POSITIONS[posterKey] ?? 'center center',
  };
}

export const EXPERIENCE_MEDIA = {
  auditorium: '/images/experience/auditorium.jpg',
  projection: '/images/experience/projection.jpg',
} as const;
