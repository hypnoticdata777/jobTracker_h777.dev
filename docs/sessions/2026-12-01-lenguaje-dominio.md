# Sesión: diferencias del dominio y lecturas para descubrir el Core

Fecha: 1 de diciembre de 2026 (America/Mexico_City).
Base: `a3c3bbe`, con PR #5 integrado en main.
Rama de trabajo: `docs/lenguaje-dominio`.

## Solicitud

Documentar primero las diferencias entre vacante, oportunidad guardada, postulación y seguimiento. El usuario no ha elegido la evolución del Core y quiere contrastar hipótesis con su experiencia actual buscando empleo. Entregar además un HTML descargable con candidatos de Core, lecturas web y ejercicios de descubrimiento.

## Alcance

Solo documentación y artefacto de lectura. No se cambian código, esquema, reglas de estados ni rutas; tampoco se selecciona un Core o se introduce una arquitectura nueva.

## Trabajo

- Documento de lenguaje ubicuo con cuatro definiciones de trabajo, evidencia de código, límites, ejemplos y preguntas pendientes.
- Corrección de términos ambiguos del glosario y enlaces de navegación en README, mapa y PLAN.
- Rama documental separada de las ramas de código.
- HTML autónomo en español, con hipótesis no seleccionadas, ruta de lectura, fuentes originales y fichas de experiencia personal.
- Investigación web de artículos y guías primarias; los resúmenes son propios y los enlaces apuntan al contenido original.

## Verificación

- Se comprobaron los enlaces locales y los bloques de seis documentos Markdown; sin errores.
- Se consultaron fuentes primarias de Fowler, DDD Crew, Microsoft Learn, Product Talk, EventStorming, Event Modeling y Domain Storytelling. Se incluyeron trece recursos consultables; se descartó una referencia que respondió 403.
- El HTML contiene cinco hipótesis sin selección, trece lecturas, diez pasos de descubrimiento y tres fichas de casos reales.
- Chromium verificó filtros, búsqueda, estado sin resultados, guardado de notas, exportación JSON e impresión mediante el botón correspondiente.
- Las interacciones funcionan después de desconectar la red; no se solicitan recursos externos automáticamente. Los artículos enlazados requieren internet.
- Se corrigió un desbordamiento móvil causado por el ancho mínimo de una tabla dentro de la cuadrícula. La versión final usa una columna minmax(0, 1fr) y el contenido principal admite reducción de ancho.
- Vista de 390 × 844 sin desbordamiento horizontal; inspección visual de la captura móvil.
- No se ejecutaron compilaciones ni pruebas de la aplicación: solo se cambió documentación y el cuaderno independiente.

## Entrega y límites del entorno

El navegador administrado bloqueó abrir file:// directamente; se sirvió el mismo HTML por un servidor local y se verificaron sus interacciones sin conexión después de cargarlo. Esta restricción del entorno no se presenta como una prueba de apertura de archivo local en todos los navegadores.

La ruta de adjuntos indicada para el chat no existe y el sistema impidió crearla por permisos de escritura, tanto con el comando normal como con la ejecución ampliada. El archivo completo se incluye en docs/dominio/descubrir-core-ddd.html y se entrega mediante una rama y PR documental para descargarlo desde GitHub. No se publica un sitio web ni se integra automáticamente en main.

La experiencia laboral del usuario no se inventó: los ejemplos son ficticios y las fichas están vacías. Ninguna hipótesis de Core se presenta como validada o elegida.
