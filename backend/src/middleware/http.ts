import type { ErrorRequestHandler, RequestHandler } from 'express';
import { performance } from 'node:perf_hooks';

type RequestLog = { event: string; method: string; path: string; status: number; durationMs: number };

export function createRequestLogger(write: (entry: RequestLog) => void = entry => console.info(JSON.stringify(entry))): RequestHandler {
  return (req, res, next) => {
    const started = performance.now();
    res.once('finish', () => {
      // Registrar patrones conocidos, nunca valores de parámetros o consultas.
      const route: unknown = req.route?.path;
      const prefix = req.originalUrl.startsWith('/api/auth/') ? '/api/auth'
        : req.originalUrl.startsWith('/api/jobs') ? '/api/jobs' : '';
      const path = typeof route === 'string' ? prefix + route : '/api/desconocida';
      const method = ['GET', 'POST', 'PATCH', 'DELETE', 'PUT', 'OPTIONS', 'HEAD'].includes(req.method) ? req.method : 'OTRO';
      write({ event: 'solicitud_http', method, path, status: res.statusCode, durationMs: Math.round((performance.now() - started) * 100) / 100 });
    });
    next();
  };
}

export function logServerError(_error: unknown): void {
  // No serializar excepciones: algunas incluyen cuerpos, consultas o credenciales.
  console.error(JSON.stringify({ event: 'error_servidor' }));
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) { next(error); return; }
  const type = typeof error === 'object' && error !== null && 'type' in error ? error.type : undefined;
  if (type === 'entity.parse.failed') {
    res.status(400).json({ error: 'El cuerpo JSON no es válido' });
    return;
  }
  if (type === 'entity.too.large') {
    res.status(413).json({ error: 'La solicitud supera el límite de 10 KiB' });
    return;
  }
  logServerError(error);
  res.status(500).json({ error: 'Error interno del servidor' });
};
