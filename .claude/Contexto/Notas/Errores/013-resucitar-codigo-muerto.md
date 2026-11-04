# 013 · Resucitar código muerto al migrar

**Fecha:** 2026-09-16
**Quién:** ejecutor-frontend
**Categoría:** alcance

## Qué pasó

Al portar el header, el ejecutor encontró que `#h-modulo` tenía JavaScript que le asignaba
texto y reglas CSS propias, pero **ningún elemento en el HTML**. Interpretó que faltaba el
elemento y lo creó en React (`<h1 id="h-modulo">` con "Módulo de X" derivado de la ruta, vía
`useLocation`). El resultado fue un título grande en pantalla que nunca había formado parte
de la interfaz. El usuario lo detectó al abrir la aplicación en la primera validación visual
del frontend y pidió quitarlo.

## Cómo se detectó

Validación visual del usuario. Ninguna verificación automática podía atraparlo: compilaba,
pasaba el build y el código en sí era correcto.

## Impacto

UI inventada en la migración. Menor en este caso, pero la interfaz dejó de ser fiel al
sistema que decía reproducir.

## Causa raíz

Deducir la intención a partir de código huérfano. JS y CSS sin elemento correspondiente casi
siempre significan lo contrario de lo que parecen: el elemento **se eliminó** de la interfaz
en algún momento y su código quedó sin limpiar. Migrar es reproducir lo que el sistema
**hacía**, no lo que su código insinúa que alguna vez pretendió hacer.

## Regla preventiva

Al migrar, la referencia es lo que el sistema **renderiza**, no lo que su código insinúa. Si
encuentras estilos o lógica sin elemento que los use, trátalo como código muerto: no lo
portes y repórtalo. Crear UI que el original no mostraba está fuera de alcance, aunque el
código parezca pedirlo.

**Dato relacionado:** en el mismo header quedó `.header-title` en `Header.css` sin ningún
elemento que use esa clase — el mismo patrón, aún sin resucitar. Sirve de ejemplo de lo que
**no** hay que hacer con él tampoco.

## Cómo verificarlo

Antes de portar un elemento, confirma que existe en el HTML del sistema de referencia, no
solo en su JS o su CSS. Un `grep` del id o la clase en los archivos de markup lo resuelve:

```bash
grep -rn "h-modulo" FrontEnd/src/layout/Header.jsx   # no debe aparecer
grep -n "header-title" FrontEnd/src/layout/Header.css  # existe sin consumidor: código muerto pendiente
```
