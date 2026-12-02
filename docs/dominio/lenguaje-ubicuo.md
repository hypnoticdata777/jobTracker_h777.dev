# Lenguaje del dominio: vacante, oportunidad guardada, postulación y seguimiento

Versión de trabajo 0.1 · 1 de diciembre de 2026 (America/Mexico_City).
Base revisada: `a3c3bbe` en `main`, con el PR #5 integrado.

## Alcance y estado de las decisiones

Se documentan cuatro conceptos a partir del sistema existente y de la conversación con su autor, quien actualmente busca empleo. Las definiciones son un punto de partida para conversar sobre casos reales; no representan una validación con varias personas ni una selección definitiva del Core.

**Acordado para esta tarea:** distinguir los cuatro conceptos y mantener visible su correspondencia con el código. **Pendiente:** elegir una evolución del Core, nuevas reglas, cardinalidades y límites de contextos. No se cambian el modelo Prisma, las rutas ni el comportamiento actual.

El lenguaje ubicuo se prueba al describir y resolver situaciones del negocio, no solo al completar un diccionario. Este documento sigue la práctica descrita por [Martin Fowler](https://martinfowler.com/bliki/UbiquitousLanguage.html) y utiliza escenarios concretos como propone la [guía de Domain Storytelling](https://domainstorytelling.org/quick-start-guide).

## 1. Vacante

**Definición de trabajo:** puesto disponible que una organización desea cubrir y cuya información conocemos por un anuncio, un contacto u otra fuente.

**Incluye:** puesto, empresa, ubicación, descripción y referencia al anuncio cuando existe. **No significa:** que la persona se haya postulado o que exista una oferta laboral dirigida a ella.

Ejemplo ficticio: una empresa anuncia un puesto de desarrollo web. Dos personas pueden conocer ese anuncio; sus decisiones y procesos personales no son parte del anuncio.

En el código actual, los datos se copian a `Job.title`, `company`, `location`, `description` y `url`. No existe un catálogo compartido de vacantes ni una identidad externa que permita deduplicarlas entre usuarios.

## 2. Oportunidad guardada

**Definición de trabajo:** una vacante que una persona incorpora a su lista para considerarla, aunque todavía no registre un envío de solicitud.

Guardar expresa interés y crea un registro personal; no envía un CV ni comunica nada a la empresa. En la interfaz, `SAVED` se presenta como «Guardada» y es el estado predeterminado al crear un registro.

Ejemplo ficticio: veo el anuncio y lo guardo para revisar requisitos mañana. La vacante describe el puesto; la oportunidad guardada expresa mi relación con él.

**Límite del sistema actual:** el estado y la fecha pueden editarse independientemente. `SAVED` o una fecha vacía no prueban por sí solos qué ocurrió fuera de la aplicación. Decidir si deben impedirse combinaciones concretas es una pregunta de negocio pendiente.

## 3. Postulación

**Definición de trabajo:** solicitud que una persona envió para ser considerada para una vacante. Puede enviarse mediante un portal, correo u otro canal.

Registrar una postulación informa de ese envío; **esta aplicación no envía solicitudes a empleadores**. Una entrevista o una oferta posterior son acontecimientos distintos.

Ejemplo ficticio: envío mi solicitud por un portal y después registro el envío en mi lista.

Hoy no existe una entidad persistida de postulación independiente. `Job.status = APPLIED` se muestra como «Postulada» y `appliedAt` puede registrar una fecha de calendario, pero no existe una regla que obligue a capturarla al elegir ese estado. No se puede afirmar que cada cambio de estado equivalga a un acontecimiento histórico registrado.

**Pendiente:** qué cuenta como envío confirmado, cómo representar varios intentos sobre la misma vacante y si debe distinguirse intención de envío de envío realizado. No se restaurará automáticamente la antigua tabla `Application` eliminada por falta de uso; una nueva entidad requeriría esas decisiones primero.

## 4. Seguimiento

**Definición de trabajo:** registro personal que mantiene lo conocido sobre una oportunidad a lo largo del tiempo: interés, envío de solicitud, situación actual y notas.

El seguimiento puede comenzar antes de postularse. Es el concepto más amplio de los cuatro; reúne información, pero no debe confundirse con la vacante de la empresa ni con un envío particular.

Hoy el conjunto de `Job` funciona como ese registro personal. `createdBy` determina su propietario; `notes` contiene texto libre; `updatedAt` indica la última edición y `statusChangedAt` el último cambio de estado registrado por la aplicación.

**Límites actuales:** no hay historial completo, entrevistas con identidad propia, recordatorios ni ofertas con condiciones. Cambiar a `ARCHIVED` sustituye el estado anterior; eliminar borra el registro. Estas operaciones no equivalen a conservar un historial del proceso.

## Relación conceptual, todavía sin imponer cardinalidades

```mermaid
flowchart LR
  V[Vacante: puesto disponible] --> O[Oportunidad guardada: interés personal]
  O --> S[Seguimiento: registro personal continuo]
  P[Postulación: solicitud enviada] --> S
  V --> P
```

El diagrama distingue significados, no define tablas, multiplicidades ni una secuencia obligatoria. Puede existir contacto con una empresa antes de guardar un anuncio, y su representación necesita discusión.

## Correspondencia con el sistema existente

| Concepto | Evidencia actual | Lo que no debemos inferir |
|---|---|---|
| Vacante | Campos descriptivos de `Job` | Una vacante global compartida por candidatos |
| Oportunidad guardada | Registro propio y etiqueta `SAVED` | Que se envió una solicitud |
| Postulación | Etiqueta `APPLIED` y fecha opcional `appliedAt` | Un envío automático, un identificador de solicitud o evidencia de recepción |
| Seguimiento | `Job` completo, propietario, notas y fechas de edición | Historial completo de entrevistas, ofertas o transiciones |

Referencias de código: [modelo Prisma](../../backend/prisma/schema.prisma), [rutas de vacantes](../../backend/src/routes/jobs.ts), [validación](../../backend/src/lib/validation.ts) y [tipos y etiquetas](../../frontend/src/types/job.ts).

## Escenarios para probar el lenguaje

Todos los ejemplos siguientes son ficticios. No se presentan como experiencias que el autor ya haya narrado.

| Situación | Cómo la describimos | Qué falta acordar |
|---|---|---|
| Guardo un anuncio y aún no envío nada | Oportunidad guardada de una vacante | ¿Cómo registrar un descarte antes del envío? |
| Envío por correo una solicitud y la anoto después | Postulación enviada; seguimiento actualizado | ¿Fecha real de envío y fecha de registro deben distinguirse? |
| Una persona reclutadora me contacta sin anuncio previo | Contacto relacionado con una posible oportunidad | ¿Existe ya una vacante conocida? ¿Se exige crearla? |
| Dos portales muestran lo que parece el mismo puesto | Dos anuncios posiblemente relacionados | ¿Cuándo son la misma vacante y quién lo confirma? |
| Me postulo otra vez a una vacante | Posibles intentos de postulación distintos | ¿Se conserva un seguimiento o se inicia otro? |
| Archivo después de una respuesta negativa | Cambio de visibilidad y resultado laboral distintos | ¿Debemos conservar ambos datos por separado? |

## Construcción del lenguaje desde un sistema ya hecho

1. Inventariar palabras de pantallas, documentos, pruebas, correos y herramientas que realmente usa la persona.
2. Narrar casos concretos sin adaptar el relato a las columnas de `Job`.
3. Marcar ambigüedades y contradicciones entre el relato y el modelo actual.
4. Formular una definición de trabajo y comprobarla repitiendo el caso con esas palabras.
5. Validar con otros casos y, cuando sea posible, con otras personas que busquen empleo.
6. Escribir escenarios de aceptación antes de cambiar una regla.
7. Refactorizar gradualmente operaciones y pruebas; mantener adaptadores hacia las rutas y el modelo actuales mientras sean necesarios.

No se cambia `Job` a cuatro tablas solo porque hay cuatro palabras. Tampoco se exige que todos los contextos utilicen un modelo global: «cuenta» en Identidad y «persona candidata» en Seguimiento pueden referirse al mismo identificador con responsabilidades distintas. [Bounded Context](https://martinfowler.com/bliki/BoundedContext.html) explica esta distinción.

## Preguntas para aportar experiencia real

- En tu última búsqueda concreta, ¿qué pasó desde que conociste el puesto hasta tu siguiente acción?
- ¿Qué información tuviste que volver a buscar y dónde estaba?
- ¿Qué decisión fue difícil y qué datos te faltaban para tomarla?
- ¿Qué significado tuvieron «me postulé», «me contactaron» y «sigue abierto» en ese caso?
- ¿Qué registraste tarde, qué olvidaste y qué efecto tuvo?
- ¿Cómo resolviste la situación sin esta aplicación?
- ¿Ese caso ocurrió varias veces o fue excepcional?

La experiencia personal es evidencia de uso valiosa. Su alcance se registra como un caso de una persona; no se generaliza automáticamente a todo el mercado. No se necesitan contraseñas, correos privados ni datos identificables de reclutadores para contar el proceso.

## Decisión sobre el Core

Se pospone la selección. Seguimiento, planificación, preparación de candidaturas y evaluación de oportunidades son hipótesis a contrastar, no nuevas funciones comprometidas. La captura de vacantes podría permanecer dentro del mismo contexto; no es obligatorio declarar un subdominio Supporting independiente.

Antes de seleccionar una ampliación se necesitan ejemplos reales, un problema concreto, una regla comprobable, un resultado útil esperado y una prueba pequeña. Los contextos y servicios se decidirán después de entender ese problema.

## Cuaderno de lectura

[Descubrir el Core desde tu experiencia](descubrir-core-ddd.html) es un HTML autónomo con hipótesis abiertas, trece lecturas y preguntas. En GitHub se puede usar «Download raw file» para guardarlo y abrirlo en un navegador. Las notas se guardan en el navegador o se exportan como JSON; no se transmiten a la aplicación.
