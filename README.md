# app-grupo-46 · Recupera+

App web para seguir la **recuperación de lesiones de jugadores de voleibol**, construida a partir de nuestro modelo entidad-relación.

## Cómo funciona

- **Base de datos:** Supabase (PostgreSQL), proyecto `app-grupo-46`. El esquema está en `supabase/migrations/`.
- **App:** HTML, CSS y JavaScript sin instalación. Se conecta a Supabase con `supabase-js`.

## Pantallas

- **Inicio:** resumen con totales y la lista de deportistas con el progreso de su plan.
- **Ficha del deportista:** sus lesiones, el plan que generan, las fases con objetivos y sesiones, y los tests funcionales con sus pruebas.
- **Una pantalla por tabla** para añadir, editar, borrar y buscar registros.

## Modelo (tablas)

| Entidad / relación | Tabla | Tipo |
|---|---|---|
| Deportista | `deportista` | entidad |
| Lesión (Sufre) | `lesion` | 1:N con deportista |
| Plan (Genera) | `plan` | 1:1 con lesión |
| Fases (Se divide) | `fase` | 1:N con plan |
| Objetivos (Fija) | `objetivo` | 1:N con fase |
| Sesión (Incluye) | `sesion` | 1:N con fase |
| Ejercicio | `ejercicio` | entidad |
| Contiene | `sesion_ejercicio` | N:M sesión–ejercicio |
| Test funcional (Realiza, Se evalúan) | `test_funcional` | 1:N con deportista y con fase |
| Prueba | `prueba` | entidad |
| Incluye | `test_prueba` | N:M test–prueba |

## Abrirla

Abre `index.html` con un servidor local (por ejemplo, la extensión Live Server de VS Code o `npx serve`), o actívala en GitHub Pages: Settings → Pages → rama `main`.

## Acciones rápidas (en la ficha del jugador)

- Marcar una sesión como **hecha** indicando el esfuerzo (RPE) y el dolor con un deslizador.
- Marcar **objetivos cumplidos** con un clic.
- **Pasar de fase** con un botón (la siguiente fase queda "en curso").
- Añadir lesión, plan, fase, sesión, ejercicio, test o prueba con los datos ya rellenados.
- Gráfica de **dolor y esfuerzo** a lo largo de las sesiones.
