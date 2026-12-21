# Palco — Sistema de Diseño (DESIGN.md)

## 1. Identidad y Dirección Visual
- **Producto:** Palco — cine boutique y boletería con selección de campos en 3D para Costa Rica.
- **Wordmark:** `PALCO` en tipografía editorial `Fraunces`, acompañado de una marca geométrica sobria inspirada en la apertura de proyección.
- **Atmósfera:** Arquitectura de sala de cine moderna en carbón profundo cálido (`#0A0B0E`), capas sólidas con contraste nítido, filetes sutiles y acento dorado cálido (`#E0A44B`) reservado estrictamente para acciones principales, pestañas activas, horarios y montos en colones (`₡`).
- **Idioma, moneda y zona horaria:** Español natural de Costa Rica (`campos`, `butacas`, `cartelera`, `funciones`, `entradas`), precios únicamente en colones (`CRC`, `₡`, sin decimales) y horarios en `America/Costa_Rica` (UTC-6).

## 2. Paleta de Color (Contraste WCAG AA >= 4.5:1)
- `--bg-base`: `#0A0B0E` (lienzo principal de la aplicación)
- `--bg-elevated`: `#0F1116` (bandas editoriales y encabezados)
- `--surface-1`: `#14161C` (tarjetas y paneles primarios)
- `--surface-2`: `#1C1F27` (controles elevados, campos de formulario, horarios)
- `--surface-3`: `#252934` (estados hover sobre superficie secundaria)
- `--border-subtle`: `#272A35` (divisores y contornos base)
- `--border-strong`: `#3F4454` (contornos activos y campos de entrada)
- `--accent-gold`: `#E0A44B` (acción principal, precio destacado; texto sobre dorado `--accent-gold-ink: #120F0A`, contraste 9.4:1)
- `--accent-gold-hover`: `#EBB45F`
- `--accent-gold-muted`: `rgba(224, 164, 75, 0.14)`
- `--text-primary`: `#F5F1E8` (contraste > 16:1 sobre `#0A0B0E` y `#14161C`)
- `--text-secondary`: `#C2BDB4` (contraste ~9.8:1 sobre `#14161C`)
- `--text-muted`: `#969189` (etiquetas secundarias, contraste ~5.7:1 sobre `#14161C`)
- `--status-ok`: `#56C78E` / `--status-ok-bg`: `#10241A` / `--status-ok-border`: `#234F39`
- `--status-error`: `#EC7A80` / `--status-error-bg`: `#2B1417` / `--status-error-border`: `#6B2D33`
- `--status-info`: `#6CA8E6` / `--status-info-bg`: `#121E2D` / `--status-info-border`: `#274463`
- `--status-warning`: `#E6B55A` / `--status-warning-bg`: `#261E11` / `--status-warning-border`: `#5E4822`

## 3. Semántica de Butacas (3D y Mapa 2D)
- **Disponible (Estándar):** `#324D6E` (indicador `#6CA8E6`)
- **VIP (Disponible):** `#A67C1C` / cuero amarillo dorado (indicador `#F2C94C`)
- **Accesible (Disponible):** `#246A7D` (indicador `#47C4D6`)
- **Tu selección (`mine`):** `#238C5C` / verde esmeralda (indicador y aro `#3DE094`)
- **Apartado temporalmente (`held`):** `#5C5347` (indicador `#948978`)
- **No disponible (`sold`):** `#6E1E26` / rojo carmesí mate (indicador `#CC434B`)

## 4. Tipografía (Texto legible >= 14px)
- **Títulos y Display:** `Fraunces` (editorial cinematográfico, `letter-spacing: -0.02em`).
- **Texto e Interfaz:** `Plus Jakarta Sans`, tamaño base `16px`, texto de interfaz y descripciones mínimo `14px` (`0.875rem`).
- **Datos tabulares:** `IBM Plex Mono` con `font-variant-numeric: tabular-nums` únicamente para horas (`07:30 p. m.`), precios (`₡4,500`), códigos de asiento (`F-08`), temporizador (`07:42`) y códigos de reserva (`PLC-7K3M9Q`).

## 5. Espaciado, Radios y Elevación
- **Escala de espaciado:** múltiplos de `4px` (`4, 8, 12, 16, 24, 32, 48, 64`).
- **Radios deliberados:**
  - `--radius-sm`: `6px` (etiquetas de formato, badges, inputs internos)
  - `--radius-md`: `10px` (botones, inputs, selectores, tarjetas de horario)
  - `--radius-lg`: `16px` (tarjetas principales, modales, panel hero)
  - `--radius-pill`: `9999px` (únicamente cápsulas compactas de estado en vivo y controles de navegación en escena 3D)
- **Elevación:** superficies planas con bordes definidos por defecto; sombra reservada para modales, menús flotantes y barra de escena 3D.

## 6. Biblioteca de Componentes (`apps/web/src/components/ui/`)
- `Button` (`primary`, `secondary`, `ghost`, `danger`; tamaños `sm`, `md`, `lg`; objetivo táctil >= `44px`; estado `loading`).
- `Card` (`default`, `elevated`, `interactive`) + `CardHeader`, `CardBody`, `CardFooter`.
- `Badge` (`neutral`, `gold`, `success`, `danger`, `info`, `warning`).
- `Input` y `Select` (etiqueta accesible, texto de ayuda, mensaje de error vinculado con `aria-describedby`, >= `14px`).
- `Tabs` (navegación por teclado `ArrowLeft` / `ArrowRight` / `Home` / `End` con roles WAI-ARIA).
- `Modal` (cierre con `Escape` y clic exterior, bloqueo de scroll, encabezado y acciones claras).
- `Skeleton`, `Alert`, `StepIndicator` y vistas de estado (`LoadingState`, `EmptyState`, `ErrorState`).

## 7. Accesibilidad y Reducción de Animaciones
- Indicador `:focus-visible` nítido de `2px solid #E0A44B` con `offset: 2px`.
- Enlace `"Saltar al contenido principal"` para navegación por teclado.
- Preferencia **Reducir animaciones** sincronizada con `prefers-reduced-motion: reduce` y control manual persistido en `localStorage` (`html[data-reduced-motion="true"]`), eliminando transiciones/animaciones decorativas en CSS y suavizando movimientos en 3D.
