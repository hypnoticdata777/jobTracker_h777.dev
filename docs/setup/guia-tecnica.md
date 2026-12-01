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
| `npm run verify:api` | Prepara la base exclusiva, inicia la API y ejecuta sus comprobaciones |
| `npm run verify:browser` | Prepara la base exclusiva e inicia servidores para Chromium |
| `npm test` | Genera cliente, revisa tipos, compila y ejecuta todas las comprobaciones |
| `npm run test:db:up` | Inicia solo PostgreSQL exclusivo de pruebas |
| `npm run audit:emails` | Informa posibles colisiones de correos sin modificar datos |
| `npm run db:up` | Inicia PostgreSQL en Docker |
| `npm run db:deploy` | Aplica las migraciones guardadas |
| `npm run db:migrate` | Crea una migración después de modificar `schema.prisma` |
| `npm run db:seed` | Restablece la cuenta y las vacantes de demostración |
| `npm run vercel-build` | Aplica migraciones solo en producción y después compila |

## Pruebas aisladas e integración continua

La aplicación local de desarrollo sigue usando `backend/.env` y PostgreSQL del puerto 5432. Las pruebas requieren una configuración independiente y **nunca utilizan DATABASE_URL de desarrollo como alternativa**.

Preparación desde la raíz:

```bash
cp backend/.env.test.example backend/.env.test
npm run test:db:up
npx playwright install chromium
npm test
```

`test:db:up` inicia únicamente el servicio `postgres-test` del perfil `test`: PostgreSQL 15 en `127.0.0.1:5433`, base y usuario `jobtracker_test`. Tiene almacenamiento temporal en memoria, separado del volumen de desarrollo. Detener o recrear ese contenedor puede perder los datos de pruebas; nunca se usa para datos que deban conservarse.

`npm test` genera Prisma, revisa tipos, compila, ejecuta las pruebas de Node y después la integración. No necesitas iniciar servidores de pruebas manualmente. El ejecutor aplica migraciones, comprueba la normalización histórica de correos, inicia API compilada e interfaz compilada, espera disponibilidad, ejecuta los guiones y detiene sus procesos al terminar o fallar.

Si Chromium ya está instalado, puedes indicar su ruta:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm test
```

Para ejecutar partes después de compilar:

```bash
npm run test:unit
npm run test:integration
npm run verify:api
npm run verify:browser
npm run test:db:stop
```

- `test:unit` requiere `npm run build` previo, porque comprueba los módulos compilados del servidor.
- `verify:api` y `verify:browser` ahora preparan su propio entorno y servidores mediante el ejecutor; ya no se ejecutan contra los servidores de desarrollo abiertos.
- Los destinos deben ser PostgreSQL local, base `jobtracker_test`, usuario `jobtracker_test` y esquema `public`. Una configuración incorrecta se rechaza antes de conectar o migrar.
- Los puertos predeterminados son 4100 y 5174. Si están ocupados, el ejecutor aborta sin detener ni reutilizar el servicio que encontró.
- Se verifica una identidad aleatoria en la salud del servidor antes de crear cuentas; una API ajena, incluso local, se rechaza.
- Los guiones crean cuentas ficticias únicas y limpian sus registros. Los archivos `work/test-results/api.log` y `web.log` contienen diagnósticos y se excluyen de Git.
- Para que el proceso sea repetible, ejecútalo de forma secuencial sobre su base exclusiva. El diseño actual no coordina ejecuciones paralelas contra esa misma base.

Configuración en `backend/.env.test` o variables de entorno:

| Variable | Uso |
|---|---|
| `TEST_DATABASE_URL` | Obligatoria: conexión exclusiva de pruebas |
| `TEST_API_PORT` | Puerto de API de pruebas; 4100 por defecto |
| `TEST_WEB_PORT` | Puerto de interfaz de pruebas; 5174 por defecto |
| `TEST_JWT_SECRET` | Clave local de pruebas; nunca se usa para producción |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` | Opcional: ejecutable Chromium ya instalado |

`TEST_RUN_ID`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NODE_ENV`, `PORT` y `API_PROXY_TARGET` se configuran para los procesos hijos por el ejecutor. No copies esos valores a tu configuración de desarrollo. `VERIFY_API_URL` y `VERIFY_WEB_URL` de los guiones anteriores ya no controlan el destino.

El flujo [.github/workflows/ci.yml](../../.github/workflows/ci.yml) ejecuta instalación, generación de cliente, tipos, compilación, pruebas de Node e integración con PostgreSQL y Chromium en cada PR y en cada push a `main`. Solo utiliza credenciales ficticias del servicio temporal y permisos de lectura del repositorio. Conserva registros limitados durante siete días; no sube archivos de entorno ni trazas de solicitudes completas.

La existencia del YAML no demuestra por sí sola que CI funciona; la bitácora de la etapa 3 registra ejecuciones reales. La protección de ramas y la obligatoriedad de los checks requieren configuración del repositorio y no se modifican automáticamente.

## Correos existentes y migración de normalización

Antes de aplicar la nueva migración sobre una base que ya tenga cuentas, ejecutar contra esa base la auditoría de solo lectura:

```bash
npm run audit:emails
```

Informa cantidades e identificadores de grupos en conflicto, sin imprimir correos ni modificar cuentas. Si existen cuentas equivalentes después de recortar y convertir a minúsculas, termina con código 1. Una persona responsable debe resolver su identidad y datos antes de continuar; no hay fusión ni borrado automático.

La migración `20261130180000_normalize_emails` vuelve a comprobar colisiones dentro de una transacción con bloqueo de escrituras sobre `User`. Si hay conflictos, revierte. Si no, normaliza correos conservando identificadores y relaciones; se mantiene la restricción única ya existente. `npm run db:deploy` aplica esta migración junto con las anteriores. No se deben editar migraciones ya aplicadas para saltarse la comprobación.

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
