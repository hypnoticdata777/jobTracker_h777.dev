# Etapa 3: aislamiento de pruebas, reglas de entrada e integración continua

Documento previo al código. Fecha: 30 de noviembre de 2026 (America/Mexico_City).
Base: `8de05f1`. Rama: `feat/etapa-3-confiabilidad`. La revisión se hará por PR; no se autoriza el merge.

## Historias de usuario y reglas

Como desarrollador, quiero ejecutar comprobaciones repetibles en una base exclusiva para detectar fallos sin modificar mis datos de desarrollo. Como usuario, quiero registrar y utilizar un correo con diferencias de espacios o mayúsculas sin crear identidades duplicadas, y recibir errores de entrada comprensibles.

- Una conexión de pruebas debe ser PostgreSQL local, base `jobtracker_test` y usuario `jobtracker_test`. No se usa `DATABASE_URL` de desarrollo como valor alternativo.
- La configuración de pruebas vive en `backend/.env.test` o variables `TEST_*`; se comparte un auxiliar entre preparación y guiones.
- La aplicación iniciada por el ejecutor usa `NODE_ENV=test`, puertos exclusivos y un identificador aleatorio comprobado en salud antes de enviar mutaciones. El servidor también rechaza una base ajena al ejecutar en modo de pruebas.
- El correo se recorta y convierte a minúsculas tanto al registrar como al iniciar sesión. Una migración de datos normaliza cuentas existentes dentro de una transacción; las colisiones abortan todo el cambio sin fusionar cuentas. Un comando de auditoría de solo lectura informa cantidades e identificadores, sin imprimir correos.
- Fechas: formato AAAA-MM-DD, año 0001–9999 y día real; no se aceptan normalizaciones de JavaScript como 30 de febrero.
- JSON inválido responde 400; cuerpo mayor de 10 KiB responde 413; errores inesperados conservan un mensaje genérico 500.
- Los registros HTTP contienen método, patrón conocido de ruta, estado y duración. No contienen parámetros de consulta, identificadores de usuario, cuerpos, cookies ni tokens. Los errores no registran el objeto completo que podría incluir esos datos.
- CI prepara PostgreSQL de pruebas, genera Prisma, revisa tipos, compila y ejecuta pruebas de Node, API y Chromium. La base pública y la protección de ramas no se modifican.

## Archivos previstos

Configuración: `docker-compose.yml`, ejemplos de entorno, `package.json` y `.github/workflows/ci.yml`.
Pruebas y ejecución: `scripts/lib/test-environment.mjs`, `scripts/run-integration.mjs`, guiones existentes y `scripts/tests/`.
Servidor: `backend/src/config/env.ts`, `backend/src/lib/validation.ts`, `backend/src/routes/auth.ts`, `backend/src/app.ts`, middleware HTTP y migración de correos. Los controladores que registraban objetos de error utilizarán el registro limitado.
Documentación: README, PLAN, guía técnica, mapa, decisiones y bitácora de esta sesión.

## Decisiones y costos

- Contenedor de pruebas separado con credenciales y puerto propios: mayor configuración y consumo local, a cambio de independencia respecto del volumen de desarrollo.
- Node conserva el papel de ejecutor y Playwright el recorrido del navegador; no se introduce otro marco de pruebas.
- Un ejecutor inicia y detiene servidores compilados y espera disponibilidad; agrega código de coordinación, pero elimina pasos manuales y conflictos con servicios ya abiertos.
- La migración conserva el índice único existente después de normalizar; bloquea brevemente escrituras de usuarios durante la transacción. Si hay colisiones se requiere una decisión humana previa, no un borrado automático.
- El registro limitado ofrece menos detalle de excepciones que imprimir objetos completos, pero evita persistir datos de solicitudes.

## Pseudocódigo

1. Leer exclusivamente configuración de pruebas y validarla antes de conectar o migrar.
2. Comprobar puertos disponibles; aplicar migraciones a la base de pruebas.
3. Verificar que la normalización aborta ante colisiones y funciona con datos no conflictivos.
4. Iniciar API e interfaz compiladas con la conexión exclusiva y una identidad de ejecución; esperar sus respuestas.
5. Antes de mutar datos, exigir identidad de salud coincidente.
6. Ejecutar casos de API y navegador; limpiar únicamente cuentas propias.
7. Propagar cualquier fallo como salida distinta de cero y detener servidores en todos los casos.
8. En CI, conservar registros de diagnóstico, sin archivos de entorno ni trazas de solicitudes completas.

## Diagrama

```mermaid
flowchart TD
  A[Leer TEST_DATABASE_URL] --> B{¿Base y usuario exclusivos?}
  B -- No --> C[Abortar antes de conectar]
  B -- Sí --> D[Migrar base de pruebas]
  D --> E{¿Correos existentes colisionan?}
  E -- Sí --> F[Abortar transacción sin modificar usuarios]
  E -- No --> G[Iniciar servidores de pruebas]
  G --> H{¿Salud e identidad coinciden?}
  H -- No --> I[Detener y fallar]
  H -- Sí --> J[Pruebas Node, API y navegador]
  J --> K[Limpiar cuentas y detener servidores]
  K --> L{¿Todas pasaron?}
  L -- No --> M[Salida no cero; CI fallida]
  L -- Sí --> N[CI correcta; revisión humana del PR]
```

## Casos y prueba de escritorio

| Entrada o situación | Resultado esperado |
|---|---|
| `TEST_DATABASE_URL` ausente y `DATABASE_URL` de desarrollo presente | Rechazo sin conexión; no hay valor alternativo |
| Base de desarrollo o usuario incorrecto en TEST_DATABASE_URL | Rechazo antes de migrar o crear registros |
| Puerto ocupado por otro servidor | No detenerlo ni utilizarlo; abortar |
| Salud de otra ejecución | Rechazo antes de crear cuentas |
| `  Ana@Example.test  ` en registro o acceso | Uso de `ana@example.test` |
| Registro simultáneo del mismo correo normalizado | Una creación y un conflicto 409 |
| Dos cuentas históricas equivalentes | Auditoría indica colisión; migración revierte sin cambiar cuentas |
| Correo histórico sin colisión | Normalizado conservando identificador y vacantes |
| `2024-02-29`, `2000-02-29` | Fechas válidas |
| `2026-02-30`, `1900-02-29`, `0000-01-01` | 400; no guardar fecha normalizada |
| JSON truncado o cuerpo mayor de 10 KiB | 400 o 413 sin datos internos |
| Error inesperado con datos sensibles en su mensaje | 500 genérico; registro limitado sin ese mensaje |
| Prueba deliberadamente fallida en la rama de revisión | CI falla y no se integra; retirar la prueba temporal y repetir CI |

La bitácora registrará pruebas ejecutadas, resultados, fallos y enlaces a CI; no se declarará completada la etapa por crear únicamente el archivo YAML.

## Distinción entre token inválido y fallo de consulta de sesión

Revisión previa: `requireAuth` respondía 401 tanto ante un JWT inválido como ante un fallo de la consulta de usuario. Se debe conservar 401 para firma/vencimiento inválidos y responder 500 genérico cuando la consulta falla; un problema del servidor no significa que las credenciales sean incorrectas.

Pseudocódigo: verificar token → si falla, 401 → consultar usuario → si la consulta falla, registrar solo el evento y devolver 500 → si no existe, 404 → si existe, continuar. Se comprobarán las tres salidas con el método de consulta sustituido en una prueba de Node, sin conectar a la base ni exponer el token.
