import express from 'express';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { createRequestLogger, errorHandler } from './middleware/http';
import { authRouter } from './routes/auth';
import { jobsRouter } from './routes/jobs';

// Construye la aplicación sin iniciar el servidor, para reutilizarla
// localmente, en funciones de Vercel o en pruebas.
export const app = express();

app.use(createRequestLogger());
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    message: 'La API de seguimiento de postulaciones está en funcionamiento',
    ...(env.NODE_ENV === 'test' ? { environment: 'test', testRunId: env.TEST_RUN_ID } : {}),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/jobs', jobsRouter);

// Las rutas desconocidas de la API también responden en español.
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use(errorHandler);

export default app;
