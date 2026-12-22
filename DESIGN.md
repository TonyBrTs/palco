# PALCO — Sistema de Diseño: The Cinema Edit (DESIGN.md)

## 1. Dirección Creativa: Editorial · Cinematográfico · Contemporáneo
- La fotografía y la tipografía construyen la identidad; la programación resuelve la tarea del usuario.
- Interfaz mayoritariamente oscura (`--carbon`) con una sección central clara (`--paper`) para la programación, alternando ritmo visual sin monotonía.
- Sin degradados decorativos, glassmorphism ni sombras intensas. Radios pequeños (`2px`–`6px`), bordes finos y botones rectangulares.

## 2. Paleta de Color
- `--carbon` (`#11110F`): Fondo principal y superficies oscuras.
- `--paper` (`#E9E5DC`): Texto principal en oscuro y fondo de la sección clara de programación.
- `--vermilion` (`#C64B35`): Acento de marca, CTA principal, indicadores activos y cierre editorial.
- `--stone` (`#77766F`): Metadatos y tonos neutros de apoyo.
- `--elevated` (`#252521`): Paneles y superficies oscuras elevadas.
- `--muted-paper` (`#B9B3A8`): Divisores, bordes y metadatos suaves.

## 3. Tipografía
- **Titulares:** `Archivo Black` (hero, títulos de sección y cierre editorial).
- **Interfaz y lectura:** `DM Sans` (`400`, `500`, `700`).
- **Datos tabulares:** `IBM Plex Mono` (horarios, precios en colones, contadores y disponibilidad).

## 4. Arquitectura de la Página Principal
1. **Header (`76px` fijo):** `PALCO.` + `CINEMA · COSTA RICA`, navegación (`Cartelera`, `Mis entradas`), CTA de acceso rápido y menú móvil accesible.
2. **Hero cinematográfico (`01`):** Fotografía protagonista a todo ancho (`70–75 %` del viewport inicial), contenido en zona inferior izquierda con contraste verificado, metadatos editoriales sin badges, CTA directo a la próxima función disponible, acción `Ver detalles` y navegación entre películas.
3. **Now Showing (`02 / NOW SHOWING`):** Cuadrícula editorial sobre Carbon Black (`5` columnas en escritorio amplio, `3` en tablet, `2` en móvil) con afiches verticales, numeración editorial discreta y sincronización con el hero.
4. **Screening Schedule (`03 / SCREENING SCHEDULE`):** Sección clara sobre Cinema Paper con selector horizontal de 4 días (`America/Costa_Rica`), filtros de formato (`Todos`, `2D`, `3D`, `IMAX`), resumen dinámico y filas expandibles con precios reales en CRC, disponibilidad y enlace directo a `/funcion/:showtimeId`.
5. **The PALCO Experience (`04 / THE EXPERIENCE`):** Composición asimétrica oscura con fotografía de sala y los tres pilares (`Your Seat`, `Your Format`, `Your Ticket`).
6. **Editorial Closing:** Banda Vermilion con el mensaje «Las mejores historias merecen una gran pantalla.» y CTA hacia la programación.
7. **Footer:** Marca, eslogan «El cine se vive antes de entrar.», navegación, moneda `CRC (₡)`, zona horaria `UTC-6` y control de movimiento reducido.
