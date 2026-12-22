export interface PosterTheme {
  ink: string;
  inkDark: string;
  paper: string;
  onInk: string;
}

const FALLBACK_INK_BY_KEY: Record<string, string> = {
  'noche-de-proyeccion': '#2340C8',
  'horizonte-de-sal': '#B3261E',
  'la-ultima-estacion': '#0F6B4F',
  'ecos-del-pacifico': '#5B2A86',
  'mecanica-del-silencio': '#0B5C73',
};

const DARK_FILL_BY_INK: Record<string, string> = {
  '#2340C8': '#182D91',
  '#B3261E': '#811A14',
  '#0F6B4F': '#0A4A36',
  '#5B2A86': '#3E1B5D',
  '#0B5C73': '#073E4E',
};

export function getPosterTheme(inkColor?: string, posterKey?: string): PosterTheme {
  const normalized = (
    inkColor ||
    (posterKey ? FALLBACK_INK_BY_KEY[posterKey] : undefined) ||
    '#2340C8'
  ).toUpperCase();

  return {
    ink: normalized,
    inkDark: DARK_FILL_BY_INK[normalized] ?? '#151A2D',
    paper: '#EEF1EC',
    onInk: '#FFFFFF',
  };
}

interface MoviePosterProps {
  posterKey: string;
  inkColor?: string;
  title: string;
  genre?: string;
  year?: number;
  rating?: string;
  className?: string;
}

/**
 * Serigrafías en dos tintas (tinta de película + papel #EEF1EC y negro tinta #151A2D),
 * con una composición editorial distinta y pensada para cada uno de los cinco títulos.
 */
export function MoviePoster({
  posterKey,
  inkColor,
  title,
  year,
  className = '',
}: MoviePosterProps) {
  const theme = getPosterTheme(inkColor, posterKey);
  const ink = theme.ink;
  const paper = theme.paper;
  const key = '#151A2D';

  return (
    <div
      role="img"
      aria-label={`Afiche en serigrafía de ${title}`}
      className={`relative overflow-hidden border border-[var(--tinta)] bg-[var(--papel)] select-none ${className}`}
    >
      <svg viewBox="0 0 300 420" className="w-full h-full block" aria-hidden="true">
        {posterKey === 'noche-de-proyeccion' && (
          <g>
            {/* Base papel + bloque de cabina en tinta cobalto */}
            <rect width="300" height="420" fill={paper} />
            <rect x="0" y="0" width="300" height="420" fill={ink} />

            {/* Haz de proyección cortando en diagonal sobre papel */}
            <polygon points="62,64 300,148 300,342 62,212" fill={paper} />

            {/* Tira de celuloide de 35 mm al margen izquierdo */}
            <rect x="14" y="14" width="34" height="392" fill={key} />
            {[28, 62, 96, 130, 164, 198, 232, 266, 300, 334, 368].map((y) => (
              <rect key={y} x="23" y={y} width="16" height="20" fill={paper} />
            ))}

            {/* Carrete de proyección en sobreimpresión tinta negra */}
            <circle cx="92" cy="96" r="46" fill={key} />
            <circle cx="92" cy="96" r="14" fill={paper} />
            <circle cx="92" cy="64" r="9" fill={ink} />
            <circle cx="122" cy="108" r="9" fill={ink} />
            <circle cx="64" cy="112" r="9" fill={ink} />

            {/* Fachada del cine histórico en San José (arcos geométricos en tinta) */}
            <path
              d="M72 420 V308 H286 V420 Z"
              fill={key}
            />
            <path d="M98 420 V346 A22 22 0 0 1 142 346 V420 Z" fill={paper} />
            <path d="M158 420 V346 A22 22 0 0 1 202 346 V420 Z" fill={paper} />
            <path d="M218 420 V346 A22 22 0 0 1 262 346 V420 Z" fill={paper} />
            <rect x="72" y="294" width="214" height="10" fill={ink} />

            {/* Sello 1978 */}
            <rect x="214" y="24" width="66" height="26" fill={key} />
            <text
              x="247"
              y="42"
              textAnchor="middle"
              fill={paper}
              fontFamily="'Big Shoulders Display', sans-serif"
              fontWeight="800"
              fontSize="20"
            >
              1978
            </text>
          </g>
        )}

        {posterKey === 'horizonte-de-sal' && (
          <g>
            {/* Cielo subterráneo en papel + desierto de sal en carmesí */}
            <rect width="300" height="420" fill={paper} />

            {/* Bóveda superior de caverna en tinta negra */}
            <path d="M0 0 H300 V92 L248 64 L182 88 L112 52 L42 78 L0 58 Z" fill={key} />

            {/* Señal acústica concéntrica cortada por el horizonte */}
            <circle cx="150" cy="212" r="118" fill="none" stroke={ink} strokeWidth="6" />
            <circle cx="150" cy="212" r="88" fill="none" stroke={ink} strokeWidth="6" />
            <circle cx="150" cy="212" r="58" fill="none" stroke={ink} strokeWidth="6" />
            <circle cx="150" cy="212" r="28" fill={ink} />

            {/* Estratos horizontales del salar lunar */}
            <rect x="0" y="212" width="300" height="208" fill={ink} />
            <rect x="0" y="232" width="300" height="6" fill={paper} />
            <rect x="0" y="256" width="300" height="10" fill={paper} />
            <rect x="0" y="286" width="300" height="14" fill={paper} />
            <rect x="0" y="322" width="300" height="20" fill={paper} />
            <rect x="0" y="366" width="300" height="28" fill={paper} />

            {/* Monolito / baliza de la expedición en tinta negra */}
            <polygon points="142,162 158,162 164,342 136,342" fill={key} />
            <rect x="147" y="176" width="6" height="24" fill={paper} />
          </g>
        )}

        {posterKey === 'la-ultima-estacion' && (
          <g>
            {/* Plano ferroviario sobre verde bosque */}
            <rect width="300" height="420" fill={ink} />

            {/* Retícula arquitectónica en papel */}
            {[60, 120, 180, 240].map((x) => (
              <line key={x} x1={x} y1="0" x2={x} y2="420" stroke={paper} strokeWidth="1.5" />
            ))}
            {[70, 140, 210, 280, 350].map((y) => (
              <line key={y} x1="0" y1={y} x2="300" y2={y} stroke={paper} strokeWidth="1.5" />
            ))}

            {/* Arco de la terminal ferroviaria */}
            <path d="M24 230 A126 126 0 0 1 276 230 Z" fill={paper} />
            <path d="M56 230 A94 94 0 0 1 244 230 Z" fill={key} />
            <path d="M96 230 A54 54 0 0 1 204 230 Z" fill={paper} />

            {/* Cerchas metálicas del techo */}
            <line x1="150" y1="104" x2="150" y2="230" stroke={key} strokeWidth="4" />
            <line x1="88" y1="138" x2="150" y2="230" stroke={key} strokeWidth="3" />
            <line x1="212" y1="138" x2="150" y2="230" stroke={key} strokeWidth="3" />

            {/* Vías convergentes sobre nieve en bloque inferior */}
            <rect x="0" y="230" width="300" height="190" fill={paper} />
            <polygon points="138,230 162,230 278,420 22,420" fill={key} />
            <polygon points="145,230 155,230 228,420 72,420" fill={ink} />

            {/* Durmientes de ferrocarril */}
            <rect x="118" y="256" width="64" height="7" fill={paper} />
            <rect x="102" y="284" width="96" height="9" fill={paper} />
            <rect x="82" y="318" width="136" height="11" fill={paper} />
            <rect x="56" y="360" width="188" height="14" fill={paper} />
          </g>
        )}

        {posterKey === 'ecos-del-pacifico' && (
          <g>
            {/* Noche del Pacífico en tinta ciruela */}
            <rect width="300" height="420" fill={ink} />

            {/* Media luna y arcos de sonar nocturno en papel */}
            <circle cx="228" cy="78" r="34" fill={paper} />
            <circle cx="242" cy="70" r="28" fill={ink} />
            <path
              d="M36 96 A124 124 0 0 1 196 190"
              fill="none"
              stroke={paper}
              strokeWidth="4"
            />
            <path
              d="M36 132 A92 92 0 0 1 162 204"
              fill="none"
              stroke={paper}
              strokeWidth="4"
            />

            {/* Aleta caudal de ballena jorobada en silueta serigráfica */}
            <path
              d="M150 264
                 C142 214 114 166 42 152
                 C70 186 98 202 120 228
                 C128 238 134 252 134 268
                 H166
                 C166 252 172 238 180 228
                 C202 202 230 186 258 152
                 C186 166 158 214 150 264 Z"
              fill={paper}
            />

            {/* Olas gráficas en escalones de tinta negra y papel */}
            <path d="M0 260 Q75 232 150 260 T300 260 V420 H0 Z" fill={key} />
            <path d="M0 302 Q75 276 150 302 T300 302 V320 Q225 294 150 320 T0 320 Z" fill={paper} />
            <path d="M0 348 Q75 322 150 348 T300 348 V366 Q225 340 150 366 T0 366 Z" fill={ink} />
            <path d="M0 390 Q75 370 150 390 T300 390 V420 H0 Z" fill={paper} />
          </g>
        )}

        {posterKey === 'mecanica-del-silencio' && (
          <g>
            {/* Mitad papel, mitad azul petróleo — dualidad instrumento y relojería */}
            <rect width="300" height="420" fill={paper} />
            <rect x="150" y="0" width="150" height="420" fill={ink} />

            {/* Caja armónica geométrica del instrumento */}
            <circle cx="150" cy="148" r="76" fill={key} />
            <circle cx="150" cy="284" r="98" fill={key} />
            <rect x="98" y="148" width="104" height="136" fill={key} />

            {/* Recortes de cintura del chelo */}
            <circle cx="62" cy="204" r="36" fill={paper} />
            <circle cx="238" cy="204" r="36" fill={ink} />

            {/* Engranaje mecánico interior en blanco papel */}
            <circle cx="150" cy="268" r="52" fill={paper} />
            <circle cx="150" cy="268" r="24" fill={ink} />
            {[0, 45, 90, 135].map((deg) => (
              <rect
                key={deg}
                x="144"
                y="204"
                width="12"
                height="128"
                fill={paper}
                transform={`rotate(${deg} 150 268)`}
              />
            ))}
            <circle cx="150" cy="268" r="36" fill={paper} />
            <circle cx="150" cy="268" r="16" fill={key} />

            {/* Cinco cuerdas verticales tensadas de borde a borde */}
            {[126, 138, 150, 162, 174].map((x) => (
              <line key={x} x1={x} y1="0" x2={x} y2="420" stroke={x === 150 ? paper : ink} strokeWidth="2.5" />
            ))}

            {/* Puente horizontal */}
            <rect x="108" y="158" width="84" height="10" fill={paper} />
          </g>
        )}

        {/* Fallback gráfico en dos tintas si se agregara un título nuevo */}
        {!(
          posterKey === 'noche-de-proyeccion' ||
          posterKey === 'horizonte-de-sal' ||
          posterKey === 'la-ultima-estacion' ||
          posterKey === 'ecos-del-pacifico' ||
          posterKey === 'mecanica-del-silencio'
        ) && (
          <g>
            <rect width="300" height="420" fill={ink} />
            <polygon points="0,0 300,140 300,280 0,420" fill={paper} />
            <circle cx="150" cy="210" r="64" fill={key} />
          </g>
        )}

        {/* Marco fino de registro de serigrafía y año */}
        <rect x="0.5" y="0.5" width="299" height="419" fill="none" stroke={key} strokeWidth="1" />
        {year && (
          <g>
            <rect x="14" y="382" width="54" height="24" fill={key} />
            <text
              x="41"
              y="399"
              textAnchor="middle"
              fill={paper}
              fontFamily="'Big Shoulders Display', sans-serif"
              fontWeight="800"
              fontSize="18"
            >
              {year}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
