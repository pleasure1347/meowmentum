import { StoreError, type SyncStore } from './store';

/**
 * The sync API (SPEC §14, step 2b), all under /api/sync:
 *   GET  /status              { setUp }                         open
 *   POST /setup               first device, with the setup code  open
 *   POST /recover             with the recovery key              open
 *   POST /pair/finish         with a pairing code                open
 *   GET  /me                  { deviceId, storeId }              signed in (Bearer token)
 *   POST /pair/start          { code, expiresAt }                signed in
 *   GET  /devices             { devices, current }               signed in
 *   DELETE /devices/<id>                                         signed in
 *   POST /recovery/rotate     { recoveryKey }                    signed in
 *   POST /push  { rows }      { accepted }                       signed in
 *   GET  /pull?after=&limit=  { rows }                           signed in
 *   GET  /has-records         { hasRecords }                     signed in
 * Errors come back as { error: code }.
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const STATUS: Record<string, number> = {
  'already-set-up': 409,
  'not-set-up': 409,
  'bad-setup': 403,
  'bad-key': 403,
  'bad-code': 403,
  locked: 429,
  'bad-request': 400,
};

export async function handleSync(store: SyncStore, setupCode: string | undefined, request: Request): Promise<Response> {
  try {
    return await route(store, setupCode, request);
  } catch (error) {
    if (error instanceof StoreError) return json({ error: error.code }, STATUS[error.code] ?? 400);
    console.error(error);
    return json({ error: 'failed' }, 500);
  }
}

async function route(store: SyncStore, setupCode: string | undefined, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/sync/, '');
  const method = request.method;
  const body = async () => ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  // Open to anyone, but each needs a secret: the setup code, the recovery key or a pairing code.
  if (method === 'GET' && path === '/status') return json({ setUp: store.isSetUp() });
  if (method === 'POST' && path === '/setup') {
    const b = await body();
    return json(await store.setUp(b.setupCode, setupCode, b.deviceName));
  }
  if (method === 'POST' && path === '/recover') {
    const b = await body();
    return json(await store.recover(b.recoveryKey, b.deviceName));
  }
  if (method === 'POST' && path === '/pair/finish') {
    const b = await body();
    return json(await store.finishPairing(b.code, b.deviceName));
  }

  // Signed-in devices only.
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  const device = await store.authenticate(token);
  if (!device) return json({ error: 'unauthorized' }, 401);

  if (method === 'GET' && path === '/me') return json({ deviceId: device.id, storeId: store.storeId() });
  if (method === 'POST' && path === '/pair/start') return json(store.startPairing());
  if (method === 'GET' && path === '/devices') return json({ devices: store.listDevices(), current: device.id });
  const remove = path.match(/^\/devices\/([0-9a-f]{32})$/);
  if (method === 'DELETE' && remove) {
    store.removeDevice(remove[1]!);
    return json({ ok: true });
  }
  if (method === 'POST' && path === '/recovery/rotate') return json({ recoveryKey: await store.rotateRecoveryKey() });
  if (method === 'POST' && path === '/push') return json({ accepted: store.push((await body()).rows) });
  if (method === 'GET' && path === '/pull') {
    return json({ rows: store.pull(Number(url.searchParams.get('after') ?? 0), Number(url.searchParams.get('limit') ?? 1000)) });
  }
  if (method === 'GET' && path === '/has-records') return json({ hasRecords: store.hasRecords() });
  return json({ error: 'not-found' }, 404);
}
