# Sesión: verificación del recorrido con PostgreSQL real

Fecha: 28 de noviembre de 2026 (America/Mexico_City).
Versión inicial: `f299aff`, rama `main`, sin cambios locales.

## Objetivo autorizado

Retomar las verificaciones pendientes de las etapas 1 y 2 del plan: instalar desde una copia nueva, preparar una base local, comprobar el recorrido real y el aislamiento entre usuarios. Mantener documentación y aplicación en español.

## Preparación antes de cambiar código

- Base elegida: PostgreSQL 15 local de Docker Compose, recién creada en este entorno. No hay credenciales de producción configuradas.
- La carga de demostración puede reemplazar únicamente los datos de la cuenta ficticia en esta base local. Se verificará su repetición.
- El navegador utilizará la API real; no se interceptarán solicitudes para simular respuestas.
- Se probarán cuentas separadas para comprobar que el filtro de propietario se aplica también en la API.
- Se corregirán los problemas que impidan completar el recorrido, documentando antes su comportamiento esperado y agregando comprobaciones apropiadas.
- No se incluyen publicación remota, integración continua ni cambios de alcance del producto en esta sesión.

## Plan

1. Revisar archivos y configuración; instalar dependencias y compilar.
2. Iniciar una base vacía, aplicar migraciones y ejecutar dos veces la carga de demostración.
3. Probar autenticación y operaciones con datos persistidos mediante la API.
4. Probar en navegador registro, sesión, alta, edición, cambio de estado, recarga, eliminación y cierre de sesión.
5. Verificar acceso sin sesión, credenciales inválidas y datos ajenos.
6. Registrar defectos reales, corregir los necesarios y repetir los casos afectados.
7. Actualizar el plan y el README con evidencia, sin declarar cerrado lo que no se haya comprobado.

## Evidencia inicial y decisiones

- Instalación, generación del cliente, revisión de tipos y compilación correctas en la versión inicial.
- Dos migraciones aplicadas sobre PostgreSQL 15 recién creado. Dos cargas consecutivas conservaron exactamente una cuenta y tres vacantes.
- La primera ejecución del guion de API falló como se esperaba en «Registro nombre-vacio»: 400 recibido frente a 201 esperado. Antes de ese caso ya comprobó operaciones de vacantes, persistencia y aislamiento.
- Corrección diseñada en `docs/features/registro-nombre-opcional.md` antes de modificar el código.
- Se conservará un guion de API con Node/fetch y otro de navegador con Playwright como comprobaciones locales repetibles. Se eligió Playwright por necesitar cookies reales, navegación y acciones de formulario; no se requiere un ejecutor adicional de pruebas. La integración continua y la base de pruebas dedicada siguen fuera de esta sesión.

## Cambios realizados

- Nombre opcional normalizado antes de validar: omitido, vacío o con espacios se guarda como `null`; un texto con contenido se recorta. Los tipos inválidos siguen rechazándose.
- Etiqueta «Nombre (opcional)» y enlaces entre crear cuenta e iniciar sesión.
- Guiones persistentes `scripts/verificar-api.mjs` y `scripts/verificar-navegador.mjs`, accesibles con `verify:api` y `verify:browser`.
- Playwright 1.65.1 agregado como dependencia de desarrollo, con archivo de versiones actualizado. El guion de API usa las dependencias existentes y `fetch` de Node.
- README, PLAN, mapa, decisiones técnicas, documentación de registro y guía operativa actualizados para separar lo comprobado localmente de lo pendiente en producción.

## Resultados finales

Entorno: Node 24.22.3, npm 11.19.1, Docker 29.9.2, PostgreSQL 15 y Chromium del entorno. Se usó una copia nueva de GitHub. Se creó `backend/.env` local con una clave aleatoria; está excluido del repositorio y no se imprimió su contenido.

| Comprobación | Resultado |
|---|---|
| Instalación inicial con `npm ci` | Correcta, 383 paquetes antes de agregar Playwright |
| `docker compose up -d` | Correcto; volumen nuevo y base local vacía |
| `npm run db:deploy` | Correcto; dos migraciones aplicadas |
| `npm run db:seed` dos veces | Correcto; una cuenta y tres vacantes en ambas ocasiones |
| Inicio del servidor y la interfaz con `npm run dev` | Correcto; puertos 4000 y 5173 |
| Acceso desde ruta protegida usando la cuenta de demostración | Correcto en Chromium con la API real |
| Prueba previa de nombre vacío | Falló con 400 frente a 201 esperado; defecto reproducido |
| Instalación limpia con el archivo final de versiones | Correcta, 385 paquetes |
| Generación explícita del cliente Prisma | Correcta |
| `npm run typecheck` | Correcto para ambos espacios y entrada de API |
| `npm run build` | Correcto para servidor e interfaz; 156 módulos procesados por Vite |
| `npm run verify:api` después de corregir | Correcto: 33 respuestas HTTP, además de aserciones sobre PostgreSQL |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run verify:browser` | Correcto: nueve grupos del recorrido real |
| Limpieza de las cuentas de cada verificación | Correcta; la base conserva solo la cuenta de demostración y sus tres vacantes |
| Repetición completa después de instalación limpia | Correcta: tipos, compilación y ambos guiones |

### Qué comprueba la API

El guion valida salud, rechazo de las cuatro operaciones de vacantes sin sesión, registro e inicio de sesión, cookie `HttpOnly`/`SameSite=Lax`, restauración de usuario, correo repetido, contraseña incorrecta, vacante inválida y enlace no permitido.

También crea una vacante intentando enviar el identificador de otro propietario, comprueba que el servidor usa el de la sesión, consulta listas de dos usuarios, rechaza modificación y eliminación ajenas, confirma persistencia por Prisma, compara `statusChangedAt` con y sin cambio de estado, rechaza ediciones vacías/estados inválidos y comprueba eliminación y cierre de sesión.

La regresión del nombre cubre omisión, texto vacío, espacios, nombre recortado y tipo inválido. Se comprueba que la base guarda Argon2id y que la respuesta de registro no revela contraseñas ni sus resúmenes.

### Qué comprueba el navegador

No se usan interceptores ni respuestas simuladas. Playwright maneja Chromium con idioma `es-MX`, zona `America/Mexico_City` y dos contextos de cookies independientes. El guion comprueba:

1. Redirección de la ruta protegida al acceso.
2. Enlaces de acceso/registro, cuenta sin nombre persistida y redirección tras registrarse.
3. Rechazo de contraseña inválida, sesión real y conservación tras recargar.
4. Creación y consulta de vacante tras recargar; fecha `17/11/2026` sin desplazamiento.
5. Edición, notas, cambio a Oferta recibida y actualización de la fecha de estado solo cuando corresponde.
6. Segundo usuario con lista vacía; solicitudes HTTP de su propio contexto rechazadas al intentar modificar o eliminar la vacante ajena.
7. Vista móvil de 390 × 844 sin desbordamiento horizontal.
8. Cancelación de eliminación que conserva el registro y confirmación que lo elimina de PostgreSQL.
9. Eliminación de cookie al salir y cambio al segundo usuario en el mismo navegador sin mostrar datos de la cuenta anterior.

Se inspeccionan directamente los registros de PostgreSQL en los puntos de persistencia. Los contextos y cuentas de verificación se cierran y limpian al terminar; los guiones limitan sus destinos a servicios locales y eliminan únicamente sus identidades ficticias.

## Alcance y pendientes

Las etapas 1 y 2 cumplen sus criterios locales. Esto no certifica un despliegue público ni todas las reglas posibles del producto. La etapa 3 queda parcialmente avanzada por los guiones repetibles y la corrección del nombre, pero sigue abierta: falta una base dedicada de pruebas, integración continua, normalización de correos, clasificación de errores de entrada y registro de solicitudes, entre otras comprobaciones.

El navegador se ejecutó contra Vite en desarrollo y el servidor local; las compilaciones de producción pasan, pero no se volvió a verificar el alojamiento Vercel/Neon. Tampoco se midieron carga, accesibilidad completa ni todos los navegadores.

La instalación conserva avisos de dependencias obsoletas y la compilación el aviso CommonJS de Vite; no impidieron las comprobaciones. No se realizó una auditoría de seguridad.

## Estado de entrega

Al terminar la verificación los cambios quedaron locales. Posteriormente el usuario autorizó hacer commit y push a `origin/main`. No se modificaron servicios remotos durante las pruebas ni se verificó un nuevo despliegue público. La guía explica cómo repetir las verificaciones; el despliegue y la integración continua permanecen como trabajo posterior.
