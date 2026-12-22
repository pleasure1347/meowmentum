import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomAction } from '../src/domain/focusRoom';
import type { ClientMessage, ServerMessage } from '../src/lib/roomProtocol';
import type { RoomSession } from './connect';

type RoomState = Extract<ServerMessage, { t: 'state' }>;

export interface RoomConnection {
  state: RoomState | null;
  /** Server clock minus this device's clock. */
  clockOffset: number;
  connected: boolean;
  authFailed: boolean;
  /** The last finished pomodoro, while it's being celebrated. */
  completed: { earned: boolean; fish: number; at: number } | null;
  send: (action: RoomAction) => void;
}

/** The room's WebSocket, reconnecting after drops (a running countdown survives them). */
export function useRoom(session: RoomSession | null): RoomConnection {
  const [state, setState] = useState<RoomState | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [connected, setConnected] = useState(false);
  const [authFailed, setAuthFailed] = useState(false);
  const [completed, setCompleted] = useState<RoomConnection['completed']>(null);
  const socket = useRef<WebSocket | null>(null);
  const you = useRef<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let closed = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const open = () => {
      const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${scheme}://${window.location.host}/api/room/${encodeURIComponent(session.instanceId)}`);
      socket.current = ws;
      ws.onopen = () => {
        retry = 0;
        setConnected(true);
        const hello: ClientMessage = { t: 'hello', token: session.token, tzOffset: new Date().getTimezoneOffset() };
        ws.send(JSON.stringify(hello));
      };
      ws.onmessage = (event) => {
        const message = JSON.parse(String(event.data)) as ServerMessage;
        if (message.t === 'state') {
          you.current = message.you;
          setClockOffset(message.now - Date.now());
          setState(message);
        } else if (message.t === 'completed') {
          setCompleted({ earned: you.current !== null && message.earners.includes(you.current), fish: message.fish, at: Date.now() });
        } else if (message.t === 'error' && message.code === 'auth') {
          setAuthFailed(true);
          closed = true;
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (closed) return;
        retry += 1;
        timer = setTimeout(open, Math.min(10_000, 500 * 2 ** retry));
      };
    };
    open();
    return () => {
      closed = true;
      clearTimeout(timer);
      socket.current?.close();
    };
  }, [session]);

  const send = useCallback((action: RoomAction) => {
    const message: ClientMessage = { t: 'action', action };
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message));
  }, []);

  return { state, clockOffset, connected, authFailed, completed, send };
}
