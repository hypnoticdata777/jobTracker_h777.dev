import dotenv from 'dotenv';
import { z } from 'zod';

// Carga backend/.env en desarrollo; en Vercel las variables ya están en process.env.
dotenv.config();

// Valor de ejemplo permitido en desarrollo, pero nunca en producción.
const PLACEHOLDER_JWT_SECRET = 'replace_with_a_strong_secret';

const envSchema = z
  .object({
    DATABASE_URL: z.string({ required_error: 'DATABASE_URL es obligatoria', invalid_type_error: 'DATABASE_URL debe ser texto' }).min(1, 'DATABASE_URL es obligatoria'),
    JWT_SECRET: z.string({ required_error: 'JWT_SECRET es obligatoria', invalid_type_error: 'JWT_SECRET debe ser texto' }).min(16, 'JWT_SECRET es obligatoria y debe tener al menos 16 caracteres'),
    JWT_EXPIRES_IN: z.string({ invalid_type_error: 'JWT_EXPIRES_IN debe ser texto' }).default('7d'),
    PORT: z.coerce.number({ invalid_type_error: 'PORT debe ser un número' }).int('PORT debe ser un entero').positive('PORT debe ser positivo').default(4000),
    TEST_RUN_ID: z.string().uuid('Identidad de pruebas inválida').optional(),
    NODE_ENV: z.enum(['development', 'test', 'production'], { errorMap: () => ({ message: 'NODE_ENV debe ser development, test o production' }) }).default('development'),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV !== 'test') return;
    let allowed = false;
    try {
      const url = new URL(value.DATABASE_URL);
      allowed = ['postgres:', 'postgresql:'].includes(url.protocol)
        && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
        && decodeURIComponent(url.pathname) === '/jobtracker_test'
        && decodeURIComponent(url.username) === 'jobtracker_test';
    } catch { /* La validación genera un mensaje sin revelar la conexión. */ }
    if (!allowed) context.addIssue({ code: z.ZodIssueCode.custom, path: ['DATABASE_URL'], message: 'El modo test exige base y usuario locales jobtracker_test' });
    if (!value.TEST_RUN_ID) context.addIssue({ code: z.ZodIssueCode.custom, path: ['TEST_RUN_ID'], message: 'La ejecución de pruebas requiere una identidad' });
  })
  .refine((value) => value.NODE_ENV !== 'production' || value.JWT_SECRET !== PLACEHOLDER_JWT_SECRET, {
    path: ['JWT_SECRET'],
    message: 'JWT_SECRET conserva el valor de ejemplo de .env.example; genera una clave segura',
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
  // Impedir el arranque cuando la clave falta o es predecible.
  throw new Error(`Configuración de entorno inválida:\n${problems.join('\n')}`);
}

export const env = parsed.data;
