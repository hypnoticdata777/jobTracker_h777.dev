# Guía técnica de instalación y operación

Esta guía reúne los comandos y detalles de implementación. Para conocer el propósito del proyecto consulta el [README](../../README.md); para las tareas y los criterios de aceptación, el [plan técnico](../../PLAN.md).

La presencia de instrucciones no implica que todos los recorridos estén verificados. El plan distingue implementación de validación.

## Instalación local

Requisitos: Node 24 (`nvm use`), npm y Docker para la base de datos. Ejecuta desde la raíz:

```bash
npm ci
cp backend/.env.example backend/.env
npm exec --workspace backend -- prisma generate
npm run db:up
npm run db:deploy
npm run db:seed
npm run dev
```

Abre http://localhost:5173. La cuenta de demostración es `demo@example.com` con contraseña `Passw0rd!`. Puedes definir `SEED_PASSWORD` al cargar los datos para cambiarla. La carga de datos reemplaza las vacantes de esa cuenta: úsala solo para demostración.

## Comandos

| Comando | Función |
|---|---|
| `npm run dev` | Inicia el servidor de la API y la interfaz |
| `npm run build` | Compila ambos espacios de trabajo para producción |
| `npm run typecheck` | Revisa los tipos sin generar archivos |
| `npm run verify:api` | Comprueba API y persistencia contra el servidor local iniciado |
| `npm run verify:browser` | Comprueba el recorrido real en Chromium contra la interfaz local iniciada |
| `npm run db:up` | Inicia PostgreSQL en Docker |
| `npm run db:deploy` | Aplica las migraciones guardadas |
| `npm run db:migrate` | Crea una migración después de modificar `schema.prisma` |
| `npm run db:seed` | Restablece la cuenta y las vacantes de demostración |
| `npm run vercel-build` | Aplica migraciones solo en producción y después compila |

## Repetir las verificaciones con base real

Usa la configuración local anterior y deja `npm run dev` ejecutándose en una terminal. En otra terminal, desde la raíz:

```bash
npm run verify:api
npx playwright install chromium
npm run verify:browser
```

La instalación de Chromium se realiza una vez en cada entorno. Si ya tienes un ejecutable compatible, puedes indicar su ruta; en la sesión de verificación se utilizó:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run verify:browser
```

No necesitas instalar Playwright aparte: es una dependencia de desarrollo del proyecto. Se ejecuta sin ventana gráfica y con idioma `es-MX` y zona `America/Mexico_City`.

- La API se consulta en `http://localhost:4000` y la interfaz en `http://localhost:5173`.
- Para puertos diferentes, define `VERIFY_API_URL` y `VERIFY_WEB_URL` respectivamente. Ambos guiones aceptan únicamente destinos HTTP locales y una `DATABASE_URL` local.
- Los guiones cargan `backend/.env`, utilizan correos ficticios aleatorios y eliminan solo las cuentas creadas por la ejecución y sus vacantes. No borran la cuenta de demostración.
- No simulan respuestas. Consultan PostgreSQL con Prisma para comprobar que la aplicación usa la misma base y que conserva los cambios.
- `verify:api` comprueba 33 respuestas y aserciones de persistencia, autorización, fechas y nombre opcional; `verify:browser` comprueba nueve grupos del recorrido, incluido cambio de cuenta en el mismo navegador.
- Los mensajes `CORRECTO` y código de salida cero indican éxito. Ante un error, corrige la causa antes de actualizar el estado del plan.

Estos guiones son comprobaciones locales, todavía sin una base de pruebas dedicada ni integración continua. No deben usarse contra un despliegue público. Las instrucciones se verificaron el 28 de noviembre de 2026; consulta la [bitácora](../sessions/2026-11-28-recorrido-real.md).

## Variables de entorno

Se definen en `backend/.env`; consulta `backend/.env.example`.

| Variable | Propósito |
|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL para la aplicación; usa agrupación de conexiones en producción |
| `DATABASE_URL_UNPOOLED` | Conexión directa para migraciones; localmente coincide con `DATABASE_URL` |
| `JWT_SECRET` | Clave para firmar sesiones, con al menos 16 caracteres; es obligatoria |
| `JWT_EXPIRES_IN` | Duración de la sesión; valor predeterminado: `7d` |
| `PORT` | Puerto local de la API; valor predeterminado: `4000` |

No publiques archivos `.env` ni claves reales. En producción sustituye el valor de ejemplo de `JWT_SECRET` por una clave segura.

## Arquitectura y recorrido de las solicitudes

El navegador utiliza rutas relativas `/api/...`; interfaz y API comparten origen y no necesitan cookies entre sitios diferentes.

- **Local:** Vite sirve la interfaz en el puerto 5173 y reenvía `/api` al servidor del puerto 4000, según `frontend/vite.config.ts`.
- **Vercel:** sirve la interfaz compilada como archivos estáticos y dirige `/api/*` a `api/index.ts`, que utiliza la misma aplicación Express, según `vercel.json`.

## Despliegue: Vercel y Neon

Un proyecto de Vercel utiliza PostgreSQL de Neon conectado mediante su catálogo de integraciones. Neon proporciona `DATABASE_URL` y `DATABASE_URL_UNPOOLED`; `JWT_SECRET` debe configurarse por separado. Cada despliegue ejecuta `npm run vercel-build`. En producción se aplican migraciones pendientes y se compila; las vistas previas solo compilan, ya que la base está conectada únicamente al entorno de producción.

## Rutas de la API

| Método | Ruta | Requiere sesión | Función |
|---|---|---|---|
| GET | `/api/health` | No | Comprueba que la API responde |
| POST | `/api/auth/register` | No | Crea una cuenta |
| POST | `/api/auth/login` | No | Inicia sesión y establece la cookie |
| POST | `/api/auth/logout` | No | Elimina la cookie de sesión |
| GET | `/api/auth/me` | Sí | Devuelve el usuario actual |
| GET | `/api/jobs` | Sí | Lista las vacantes del usuario |
| POST | `/api/jobs` | Sí | Crea una vacante |
| PATCH | `/api/jobs/:id` | Sí | Actualiza una vacante propia |
| DELETE | `/api/jobs/:id` | Sí | Elimina una vacante propia |

Una vacante ajena responde con 404 para no revelar que existe.

## Vocabulario de estados

| Valor interno | Etiqueta visible |
|---|---|
| `SAVED` | Guardada |
| `APPLIED` | Postulada |
| `INTERVIEWING` | En entrevista |
| `OFFER` | Oferta recibida |
| `REJECTED` | Rechazada |
| `ARCHIVED` | Archivada |

Las fechas visibles utilizan `es-MX`. Las fechas de postulación conservan su día de calendario mediante UTC.
