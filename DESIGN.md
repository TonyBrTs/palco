# Palco — Design System (DESIGN.md)

## Identity & Mood
- **Product:** Palco (sistema web de boletería y selección de campos en 3D).
- **Wordmark:** `PALCO` en tipografía editorial `Fraunces` (sin logotipo icónico inventado).
- **Mood:** Sala de cine moderna justo antes de que se atenúen las luces: carbón aterciopelado cálido que deja respirar los pósters y la pantalla 3D iluminada, guiado por dorado de señalización de pasillo.
- **Currency & Locale:** Español natural (`campos`, `cartelera`, `entrada`), precios exclusivamente en colones costarricenses (`CRC`, `₡`, sin decimales, ej. `₡3,800`).

## Color Palette (WCAG AA >= 4.5:1 verified)
- `--bg-base`: `#0F0F11` (fondo principal carbón profundo)
- `--surface-1`: `#18181C` (tarjetas y paneles primarios)
- `--surface-2`: `#232329` (controles elevados, inputs, selectores)
- `--border-subtle`: `#2E2E36` (divisores y contornos)
- `--border-strong`: `#454552` (borde en hover/activo)
- `--accent-gold`: `#E0A44B` (dorado cálido de proyección; texto sobre dorado: `#12100C`, contraste ~9.6:1)
- `--accent-gold-hover`: `#EAB564`
- `--text-primary`: `#F4F1EA` (blanco pergamino sobre `#0F0F11` y `#18181C`, contraste > 14:1)
- `--text-secondary`: `#B8B4AC` (texto secundario sobre `#18181C`, contraste ~8.3:1)
- `--status-error`: `#E56B6F` (fondo tenue `#2C1618`)
- `--status-ok`: `#5EB88A` (fondo tenue `#13261D`)

## Semantic Seat Colors (3D & 2D)
- **Disponible Estándar:** `#3A4150` (hover `#515B70`)
- **Disponible VIP:** `#7C2D3E` (hover `#9B3B50`, geometría más amplia con reposabrazos)
- **Disponible Accesible:** `#3882C4` (hover `#4D9BE0`, espacio lateral + ícono accesible en 2D)
- **Tu selección (`mine`):** `#E0A44B` (dorado proyectado, elevación sutil en 3D)
- **Apartado temporalmente (`held`):** `#6B5839` (ámbar apagado, bloqueado)
- **Ocupado (`sold`):** `#1E1F24` (carbón inactivo)

## Typography
- **Display / Títulos:** `Fraunces` (editorial de cartelera)
- **Interfaz / Cuerpo:** `Plus Jakarta Sans` (legibilidad moderna)
- **Datos tabulares:** `IBM Plex Mono` con `font-variant-numeric: tabular-nums` únicamente para códigos de campo (`F-08`), horarios (`19:30`), contador de retención (`06:42`) y códigos de reserva (`PLC-7K3M9Q`).

## Craft & Accessibility Rules
- Navegación real sin enlaces muertos: `PALCO` (`/`), `Cartelera` (`/`), `Buscar entrada` (`/entrada`).
- Objetivos táctiles mínimos de `44px` en móvil, cero desbordamiento horizontal.
- Indicador de foco visible en `:focus-visible` (`2px solid #E0A44B` con offset).
- Todo flujo de datos incluye estado de carga, vacío y error real.
- Prohibidos en textos de interfaz: rayas largas (`—`), estadísticas o reseñas inventadas, gradientes azul-morado genéricos o adornos sin propósito.
