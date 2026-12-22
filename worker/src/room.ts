import { DurableObject } from 'cloudflare:workers';
import { IDLE_TIMER, ROOM_FISH, advanceRoom, applyRoomAction, fishEarners, type RoomAction, type RoomTimer } from '../../src/domain/focusRoom';
import type { ClientMessage, RoomPerson, ServerMessage } from '../../src/lib/roomProtocol';
import { roomDurations, userFromToken, type Env, type RoomUser } from './env';

/** Kept on each connection (survives hibernation). */
interface Attachment {
  user: RoomUser | null;
  tzOffset: number;
}

const ACTIONS: readonly RoomAction[] = ['start', 'pause', 'resume', 'stop'];

/**
 * One Discord Activity instance: a shared pomodoro for everyone in it (SPEC §14,
 * phase 13). Uses the WebSocket Hibernation API, so an idle room costs nothing.
 */
export class FocusRoom extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ user: null, tzOffset: 0 } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    let message: ClientMessage;
    try {
      message = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)) as ClientMessage;
    } catch {
      return this.send(ws, { t: 'error', code: 'bad-message' });
    }
    const attachment = ws.deserializeAttachment() as Attachment;

    if (message.t === 'hello') {
      const user = typeof message.token === 'string' ? await userFromToken(this.env, message.token) : null;
      if (!user) {
        this.send(ws, { t: 'error', code: 'auth' });
        return ws.close(4001, 'auth');
      }
      const tzOffset = Number.isFinite(message.tzOffset) ? Math.max(-840, Math.min(840, message.tzOffset)) : 0;
      ws.serializeAttachment({ user, tzOffset } satisfies Attachment);
      const timer = await this.timer();
      if (timer.phase === 'focus' || timer.phase === 'paused') await this.markSeen([user.id], Date.now());
      return this.broadcast();
    }

    if (message.t === 'action' && attachment.user && ACTIONS.includes(message.action)) {
      const now = Date.now();
      const before = await this.timer();
      const after = applyRoomAction(before, message.action, now, attachment.user.name, roomDurations(this.env));
      if (after === before) return;
      if (after.phase === 'focus' && after.focusStartedAt === now) {
        // A new pomodoro: everyone here now counts from its start.
        await this.ctx.storage.put('seenAt', {});
        await this.markSeen(this.people().map((p) => p.user.id), now);
      }
      await this.save(after);
      return this.broadcast();
    }

    this.send(ws, { t: 'error', code: 'bad-message' });
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // already closed
    }
    await this.broadcast();
    await this.tidyIfEmpty();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011, 'error');
  }

  /** A phase's time is up: pay out a finished pomodoro, then move on. */
  async alarm(): Promise<void> {
    const now = Date.now();
    const durations = roomDurations(this.env);
    const { timer, completed } = advanceRoom(await this.timer(), now, durations);
    if (completed) {
      const seenAt = ((await this.ctx.storage.get<Record<string, number>>('seenAt')) ?? {}) as Record<string, number>;
      const earners = fishEarners(
        this.people().map((p) => p.user.id),
        seenAt,
        completed,
        durations,
      );
      if (earners.length > 0) await this.wallet().credit(earners, completed.endedAt);
      await this.ctx.storage.put('seenAt', {});
      for (const ws of this.ctx.getWebSockets()) this.send(ws, { t: 'completed', earners, fish: ROOM_FISH });
    }
    await this.save(timer);
    await this.broadcast();
    await this.tidyIfEmpty();
  }

  // --- helpers ---------------------------------------------------------------

  /**
   * An empty room with no timer running is forgotten. A running one is kept, so
   * someone whose connection dropped comes back to the same countdown.
   */
  private async tidyIfEmpty(): Promise<void> {
    if (this.people().length > 0) return;
    if ((await this.timer()).phase !== 'idle') return;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  private async timer(): Promise<RoomTimer> {
    return (await this.ctx.storage.get<RoomTimer>('timer')) ?? { ...IDLE_TIMER };
  }

  private async save(timer: RoomTimer): Promise<void> {
    await this.ctx.storage.put('timer', timer);
    if (timer.endsAt !== null) await this.ctx.storage.setAlarm(timer.endsAt);
    else await this.ctx.storage.deleteAlarm();
  }

  /** Remembers when people first showed up during the current pomodoro. */
  private async markSeen(ids: string[], now: number): Promise<void> {
    const seenAt = (await this.ctx.storage.get<Record<string, number>>('seenAt')) ?? {};
    let changed = false;
    for (const id of ids) {
      if (seenAt[id] === undefined) {
        seenAt[id] = now;
        changed = true;
      }
    }
    if (changed) await this.ctx.storage.put('seenAt', seenAt);
  }

  /** Signed-in connections (someone with two windows appears once in the list, not here). */
  private people(): { ws: WebSocket; user: RoomUser; tzOffset: number }[] {
    const out: { ws: WebSocket; user: RoomUser; tzOffset: number }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const a = ws.deserializeAttachment() as Attachment | null;
      if (a?.user) out.push({ ws, user: a.user, tzOffset: a.tzOffset });
    }
    return out;
  }

  private wallet() {
    return this.env.WALLET.get(this.env.WALLET.idFromName('global'));
  }

  private async broadcast(): Promise<void> {
    const people = this.people();
    const unique = new Map<string, { user: RoomUser; tzOffset: number }>();
    for (const p of people) if (!unique.has(p.user.id)) unique.set(p.user.id, p);
    const now = Date.now();
    const summary: Record<string, { today: number; fish: number }> = unique.size > 0 ? await this.wallet().summary([...unique.values()].map((p) => ({ id: p.user.id, tzOffset: p.tzOffset })), now) : {};
    const list: RoomPerson[] = [...unique.values()].map(({ user }) => ({
      id: user.id,
      name: user.name,
      avatar: user.avatar,
      today: summary[user.id]?.today ?? 0,
      fish: summary[user.id]?.fish ?? 0,
    }));
    const timer = await this.timer();
    for (const p of people) this.send(p.ws, { t: 'state', now, timer, people: list, you: p.user.id, durations: roomDurations(this.env) });
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // the socket went away; its close handler tidies up
    }
  }
}
