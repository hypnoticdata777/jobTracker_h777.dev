# Sesión: avisos accesibles en acceso y registro

Fecha: 3 de diciembre de 2026 (America/Mexico_City).

## Diseño previo

Historia: como persona que utiliza un lector de pantalla, quiero que los errores al iniciar sesión o crear una cuenta se identifiquen como alertas.

Cambio: agregar `role="alert"` a los contenedores condicionales de error de LoginPage y RegisterPage. Se conservan los mensajes y el comportamiento de autenticación.

Pseudocódigo: recibir error → actualizar el mensaje → mostrarlo dentro de un contenedor con semántica de alerta.

```mermaid
flowchart LR
  A[Error de solicitud] --> B[Actualizar mensaje]
  B --> C[Mostrar contenedor con role alert]
```

Prueba de escritorio: sin error no se presenta el contenedor; con un error se presenta el texto existente con el atributo de alerta. La experiencia concreta de anuncio depende del lector de pantalla y no se afirma validación manual con tecnología de asistencia.

## Verificación

`npm run build --workspace frontend`: correcto (TypeScript y compilación de producción).

`git diff --check`: correcto.

No se añadieron pruebas automáticas para este cambio de semántica HTML. No se realizó una prueba manual con lector de pantalla.
