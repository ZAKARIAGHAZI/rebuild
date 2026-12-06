import express, { type ErrorRequestHandler, type Request } from 'express';
import { ApiError, statusCodes } from './errors.js';
import { isUserId, profile, type UserId } from './identity.js';
import { createInput, emptyBody, validateId } from './validation.js';
import type { Ledger } from './gateway.js';

export type Logger = (entry: { code: string; transactionId?: string }) => void;
export function createApp(ledger: Ledger, log: Logger = entry => console.error(JSON.stringify(entry))) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    if (['http://localhost:5173', 'http://127.0.0.1:5173'].includes(req.get('Origin') ?? '')) {
      res.setHeader('Access-Control-Allow-Origin', req.get('Origin')!);
      res.vary('Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Demo-User');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
    }
    next();
  });
  app.get('/health', (_req, res) => { res.json({ status: 'ok' }); });
  app.use('/api', (req, res, next) => {
    const user = req.get('X-Demo-User');
    if (!isUserId(user)) throw new ApiError('INVALID_DEMO_USER', 'Select one of the four enrolled demo users with X-Demo-User.');
    res.locals.user = user;
    next();
  }, express.json({ limit: '16kb', strict: true }));
  app.get('/api/me', (_req, res) => { res.json({ data: profile(res.locals.user as UserId) }); });
  app.get('/api/lots', async (_req, res) => { res.json({ data: await ledger.evaluate(res.locals.user, 'ListLots', []) }); });
  app.get('/api/lots/:id', async (req, res) => {
    res.json({ data: await ledger.evaluate(res.locals.user, 'ReadLot', [validateId(req.params.id)]) });
  });
  app.get('/api/lots/:id/history', async (req, res) => {
    res.json({ data: await ledger.evaluate(res.locals.user, 'GetLotHistory', [validateId(req.params.id)]) });
  });
  const requireJson = (req: Request) => {
    if (!req.is('application/json')) throw new ApiError('VALIDATION_ERROR', 'Send an application/json object.');
  };
  app.post('/api/lots', async (req, res) => {
    requireJson(req);
    const input = createInput(req.body);
    res.status(201).json(await ledger.submit(res.locals.user, 'CreateLot', [JSON.stringify(input)]));
  });
  for (const [route, method] of [['reserve', 'ReserveLot'], ['confirm-pickup', 'ConfirmPickup']] as const) {
    app.post(`/api/lots/:id/${route}`, async (req, res) => {
      requireJson(req); emptyBody(req.body);
      res.json(await ledger.submit(res.locals.user, method, [validateId(req.params.id)]));
    });
  }
  app.use((_req, _res) => { throw new ApiError('NOT_FOUND', 'Route not found.'); });
  const errors: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
    const parser = error as { type?: string; status?: number } | null;
    const malformed = parser?.type?.startsWith('entity.') || parser?.status === 400 || parser?.status === 415;
    const failure = error instanceof ApiError ? error : malformed
      ? new ApiError('VALIDATION_ERROR', 'Invalid JSON request, encoding, or body size.')
      : new ApiError('INTERNAL_ERROR', 'The request could not be completed.');
    log({ code: failure.code, ...(failure.transactionId ? { transactionId: failure.transactionId } : {}) });
    res.status(statusCodes[failure.code]).json({ error: { code: failure.code, message: failure.message } });
  };
  app.use(errors);
  return app;
}
