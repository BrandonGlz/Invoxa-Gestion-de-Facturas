# 012 · Ejecutar una instrucción sin verificar sus afirmaciones

**Fecha:** 2026-09-16  
**Quién:** todos los roles  
**Categoría:** verificación

## Qué pasó

Dos casos reales de la misma sesión:

1. El coordinador encargó corregir unas rutas en el banco de errores afirmando que la entrada
   002 citaba `FrontEnd/Js/Descargas.js`. El agente abrió el archivo: la entrada citaba
   `FrontEnd/src/servicios/descargas.js`. La afirmación del encargo era **falsa**, y el agente
   se negó a ejecutarlo, apoyándose además en una regla del propio banco que la petición
   contradecía ("no se editan las entradas después de creadas").
2. En otro encargo, el coordinador dio el nombre de una carpeta y lo corrigió a mitad de tarea
   con un nombre distinto. El agente no aplicó ninguno de los dos a ciegas: comprobó con
   `ls -d` cuál existía de verdad antes de reescribir 53 rutas.

## Cómo se detectó

En ambos casos, porque el agente abrió el archivo o corrió `ls` antes de editar, en lugar de
tomar el encargo como descripción fiel del repositorio.

## Impacto

Si el primero hubiera obedecido, habría alterado el relato de un error documentado — borrando
justamente la evidencia que la entrada conserva. El segundo habría dejado 53 rutas apuntando a
una carpeta inexistente.

## Causa raíz

Tratar el encargo como una descripción verificada del repositorio. No lo es: quien lo escribe
también trabaja de memoria, hereda datos de reportes previos y puede equivocarse. La entrada
008 ya dice que el reporte de un agente es una hipótesis; **la instrucción recibida también lo
es**, y esa dirección faltaba por escrito.

## Regla preventiva

Antes de actuar sobre una afirmación factual de tu encargo — que un archivo existe, que
contiene cierto texto, que una ruta o una firma es tal — **compruébala**. Si resulta falsa, no
la ejecutes: dilo en tu reporte con la evidencia y propón lo correcto. Esto aplica a **hechos
comprobables**, no a decisiones: qué se quiere construir, qué criterio de diseño se adopta o
qué prioridad tiene algo son decisiones del usuario o del coordinador, y ahí no cabe discutir,
solo pedir aclaración si son ambiguas.

## Cómo verificarlo

```bash
# Antes de editar, confirma cada ruta que el encargo mencione:
ls <ruta_citada_en_el_encargo>
find . -name "<archivo_citado>"

# Si el encargo dice "el archivo X dice Y", confírmalo:
grep -n "Y" <archivo_X>

# Si no coincide, no ejecutes esa parte del encargo — repórtalo con la evidencia real.
```
