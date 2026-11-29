# Corrección: registro con nombre opcional y navegación de acceso

Documento previo a la corrección, 28 de noviembre de 2026.

## Historia de usuario

Como persona que se registra, quiero poder dejar mi nombre vacío, porque es opcional, y encontrar cómo pasar de iniciar sesión a crear una cuenta y volver.

## Comportamiento esperado y alcance

- Correo y contraseña siguen siendo obligatorios y conservan sus reglas.
- Nombre omitido, vacío o formado solo por espacios significa «sin nombre»; se guarda como `null`.
- Un nombre con contenido se recorta y conserva.
- El formulario identifica el nombre como opcional.
- Ambas pantallas ofrecen un enlace visible hacia la otra.
- No se cambian identificadores, normalización de correos, token ni duración de sesión en esta corrección.

## Defecto a comprobar

El formulario envía `name: ''` cuando no se escribe nada, pero `registerSchema` aplica `trim().min(1)` a ese campo. Así, una opción presentada como no obligatoria produce un error 400. La comprobación inicial de API debe reproducirlo antes de modificar el esquema.

## Pseudocódigo

1. Leer el nombre recibido.
2. Si es texto, recortar espacios; si queda vacío, interpretarlo como ausente.
3. Validar el nombre opcional, correo y contraseña con el esquema.
4. Crear el usuario usando `null` cuando el nombre está ausente.
5. Presentar enlaces entre registro y acceso; después del registro conservar la redirección a iniciar sesión.

## Diagrama

```mermaid
flowchart TD
  A[Solicitud de registro] --> B{¿Nombre es texto?}
  B -- Sí --> C[Recortar espacios]
  C --> D{¿Quedó vacío?}
  D -- Sí --> E[Interpretar como ausente]
  D -- No --> F[Conservar nombre]
  B -- No --> G[Validar tipo original u omisión]
  E --> H[Validar campos]
  F --> H
  G --> H
  H --> I{¿Datos válidos?}
  I -- No --> J[400 con mensajes en español]
  I -- Sí --> K[Crear cuenta; nombre ausente se guarda como null]
```

## Prueba de escritorio

| Nombre recibido | Valor validado | Resultado esperado |
|---|---|---|
| Campo omitido | Ausente | 201, `name: null` |
| `""` | Ausente | 201, `name: null` |
| `"   "` | Ausente | 201, `name: null` |
| `"  Ana  "` | `"Ana"` | 201, nombre recortado |
| `42` | Tipo inválido | 400 |

## Comprobación

Verificar estos casos en la API real, con PostgreSQL local. Repetir en navegador el registro sin nombre, usar ambos enlaces y completar el recorrido. El guion reutilizable de API usará Node y `fetch`, sin un nuevo ejecutor; creará cuentas propias y limpiará solo esos registros. La revisión del navegador utilizará Playwright temporal, sin respuestas simuladas. Esto no sustituye la futura integración continua.
