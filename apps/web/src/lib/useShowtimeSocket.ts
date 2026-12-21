import { useEffect, useRef, useState } from 'react';
import type { WsServerEvent } from '@palco/shared';

export type SocketConnectionState = 'connecting' | 'connected' | 'reconnecting';

export function useShowtimeSocket(
  showtimeId: number | null,
  onEvent: (event: WsServerEvent) => void,
  onReconnect: () => void
): SocketConnectionState {
  const [state, setState] = useState<SocketConnectionState>('connecting');
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);
  onEventRef.current = onEvent;
  onReconnectRef.current = onReconnect;

  useEffect(() => {
    if (!showtimeId) return;

    let disposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let hasConnectedOnce = false;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws?showtimeId=${showtimeId}`;
      setState(hasConnectedOnce ? 'reconnecting' : 'connecting');

      ws = new WebSocket(url);

      ws.onopen = () => {
        if (disposed) {
          ws?.close();
          return;
        }
        const wasReconnect = hasConnectedOnce;
        hasConnectedOnce = true;
        attempt = 0;
        setState('connected');
        if (wasReconnect) {
          onReconnectRef.current();
        }
      };

      ws.onmessage = (evt) => {
        if (disposed) return;
        try {
          const parsed = JSON.parse(String(evt.data)) as WsServerEvent;
          onEventRef.current(parsed);
        } catch {
          // Ignore malformed packets
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setState('reconnecting');
        const delayMs = Math.min(1000 * 2 ** attempt, 8000);
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        if (!disposed && ws?.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [showtimeId]);

  return state;
}
