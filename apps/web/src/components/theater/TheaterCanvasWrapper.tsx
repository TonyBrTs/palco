import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import type { HallLayoutConfig, SeatWithStatus } from '@palco/shared';
import type { HallZone } from './hallZones.js';
import { TheaterScene3D, type ViewLevel } from './TheaterScene3D.js';

let cachedWebGlSupport: boolean | null = null;

function detectWebGlSupportOnce(): boolean {
  if (cachedWebGlSupport !== null) return cachedWebGlSupport;
  try {
    if (typeof window === 'undefined' || !window.WebGLRenderingContext) {
      cachedWebGlSupport = false;
      return false;
    }
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedWebGlSupport = false;
      return false;
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedWebGlSupport = true;
    return true;
  } catch {
    cachedWebGlSupport = false;
    return false;
  }
}

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Fallback renders cleanly
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface TheaterCanvasWrapperProps {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  hallName: string;
  movieTitle: string;
  seats: SeatWithStatus[];
  zones: HallZone[];
  level: ViewLevel;
  activeZoneId: string | null;
  focusedSeatId: number | null;
  hoveredZoneId: string | null;
  onZoneHover: (zone: HallZone | null) => void;
  onZoneSelect: (zone: HallZone) => void;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
  fallback2D: ReactNode;
}

export function TheaterCanvasWrapper(props: TheaterCanvasWrapperProps) {
  const [contextLost, setContextLost] = useState(false);
  const webglAvailable = detectWebGlSupportOnce();

  if (!webglAvailable || contextLost) {
    return (
      <div className="space-y-3 p-3">
        <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          {contextLost
            ? 'El contexto gráfico 3D se interrumpió. Mostrando el mapa 2D sincronizado en tiempo real.'
            : 'Tu navegador no tiene WebGL activo para la vista 3D. Mostrando el mapa 2D sincronizado en tiempo real.'}
        </div>
        {props.fallback2D}
      </div>
    );
  }

  return (
    <CanvasErrorBoundary
      fallback={
        <div className="space-y-3 p-3">
          <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] px-4 py-3 text-xs text-[var(--text-secondary)]">
            No pudimos iniciar el visor 3D en este dispositivo. Puedes escoger tus campos en el mapa 2D.
          </div>
          {props.fallback2D}
        </div>
      }
    >
      <TheaterScene3D
        layout={props.layout}
        rowsCount={props.rowsCount}
        colsCount={props.colsCount}
        hallName={props.hallName}
        movieTitle={props.movieTitle}
        seats={props.seats}
        zones={props.zones}
        level={props.level}
        activeZoneId={props.activeZoneId}
        focusedSeatId={props.focusedSeatId}
        hoveredZoneId={props.hoveredZoneId}
        onZoneHover={props.onZoneHover}
        onZoneSelect={props.onZoneSelect}
        onSeatHover={props.onSeatHover}
        onSeatSelect={props.onSeatSelect}
        onContextLost={() => setContextLost(true)}
      />
    </CanvasErrorBoundary>
  );
}
