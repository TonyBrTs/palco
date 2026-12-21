import { Component, type ErrorInfo, type ReactNode } from 'react';
import type { HallLayoutConfig, SeatWithStatus } from '@palco/shared';
import { TheaterScene3D, type CameraPreset } from './TheaterScene3D.js';

function detectWebGlSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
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
  movieTitle: string;
  seats: SeatWithStatus[];
  cameraPreset: CameraPreset;
  povSeatId: number | null;
  onSeatClick: (seat: SeatWithStatus) => void;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  fallback2D: ReactNode;
}

export function TheaterCanvasWrapper(props: TheaterCanvasWrapperProps) {
  const webglAvailable = detectWebGlSupport();

  if (!webglAvailable) {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          Tu navegador no tiene WebGL activo para la vista 3D. Mostrando el mapa 2D sincronizado en tiempo real.
        </div>
        {props.fallback2D}
      </div>
    );
  }

  return (
    <CanvasErrorBoundary
      fallback={
        <div className="space-y-3">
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
        movieTitle={props.movieTitle}
        seats={props.seats}
        cameraPreset={props.cameraPreset}
        povSeatId={props.povSeatId}
        onSeatClick={props.onSeatClick}
        onSeatHover={props.onSeatHover}
      />
    </CanvasErrorBoundary>
  );
}
