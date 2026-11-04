# Organización del frontend — carpetas, funciones y verificación

Cómo se estructura `FrontEnd/src/` en React/Vite y qué procedimientos seguir al trabajar.
Complementa a `3-estructura-frontend.md` (detalle por componente) y a `1-reglas.md` (política).

## Árbol canónico

```
FrontEnd/
├── README.md                  Guía rápida de stack, requisitos, comandos, variables de entorno.
├── DEPENDENCIAS.md            Detalle de librerías y por qué se incluyeron.
├── vite.config.js             Configuración de alias (@), dev server, build.
├── package.json               Dependencias (react, react-router-dom, recharts, vite).
├── .env.example               VITE_API_URL — documenta la única variable.
├── .env.local                 (no versionado) — valores reales en desarrollo.
├── index.html                 HTML shell único (punto de entrada del navegador).
├── public/                    Assets servidos tal cual (favicon, etc).
└── src/
    ├── main.jsx               import React, crea raíz con createRoot + <BrowserRouter>.
    ├── App.jsx                Árbol de rutas + code-splitting + RutaProtegida.
    ├── config/entorno.js      VITE_API_URL + constantes globales (CLAVE_SESION, etc).
    ├── servicios/             Funciones sin estado (no hooks):
    │   ├── api.js             fetch centralizado + 401 handling.
    │   ├── endpoints.js       Todas las rutas de la API.
    │   ├── errores.js         mensajeErrorSeguro.
    │   ├── descargas.js       descargarArchivo.
    │   └── fechas.js          Helpers de formato.
    ├── contextos/
    │   ├── SesionContexto.jsx React Context + sessionStorage.
    │   └── RefrescoContexto.js Pub-sub de refrescos inmediatos.
    ├── hooks/                 useSesion, useApi, useRol, (otros).
    ├── componentes/           Compartidos:
    │   ├── store.js            Pub-sub mínimo.
    │   ├── Toast.jsx           mostrarToast.
    │   ├── Confirmacion.jsx    mostrarConfirmacion.
    │   ├── Cargando.jsx        mostrarCargando/ocultarCargando.
    │   ├── Modal.jsx           Modal genérico (pocas veces usado directo).
    │   ├── RutaProtegida.jsx   Wrapper de rutas.
    │   └── PlaceholderModulo.jsx  Para módulos aún no hechos.
    ├── layout/                Shell de app autenticada (header, sidemenu):
    │   ├── Layout.jsx          Contenedor principal.
    │   ├── Header.jsx / Header.css   Perfil, logout, notificaciones.
    │   ├── Sidemenu.jsx / Sidemenu.css  Navegación, RBAC, badges.
    │   └── IconoNotificacion.jsx  SVG por tipo.
    ├── paginas/               Una carpeta por módulo/pantalla:
    │   ├── login/             Funcional: Login, recuperación, nueva contraseña.
    │   ├── dashboard/         KPIs, gráficas recharts.
    │   ├── facturas/          Listado + 4 modales + vista pendientes.
    │   ├── proveedores/       KPIs + tabla + CRUD.
    │   ├── usuarios/          KPIs + tabla + CRUD (2 pasos).
    │   ├── perfil/            Autoservicio: datos personales + cambio de contraseña.
    │   ├── reportes/          Orquestador + 1 modal parametrizado (generación/programación) + vista previa.
    │   ├── historial/         Auditoría: KPI + tabla + filtro.
    │   └── configuracion/     Formulario: parámetros globales.
    ├── estilos/
    │   └── global.css         CSS global (portado, no duplicado en componentes).
    └── assets/                Íconos + imágenes reorganizados:
        ├── iconos/
        │   ├── comunes/, dashboard/, facturas/, header/, proveedores/, reportes/,
        │   │ sidemenu/, usuarios/  (cada módulo con su carpeta de iconos).
        │   └── (cada carpeta con index.js de reexportación).
        └── imagenes/          Imágenes generales (logos, banners).
```


## Reglas de organización

1. **Una carpeta = un módulo/pantalla.** Nada de archivos `MiComponente.jsx` sueltos en `src/`.
2. **Modales dentro de la carpeta del módulo,** no un componente genérico compartido. Patrón:
   `Modulo.jsx` (orquestador) + `ModalX.jsx` (sub-componentes).
3. **Lógica compartida → `servicios/`, `hooks/`, `componentes/`:**
   - `servicios/api.js` — fetch con `credentials: 'include'`.
   - `servicios/endpoints.js` — todas las URLs.
   - `hooks/useApi.js` — call wrapper con cargando/error.
   - `hooks/useRol.js` — RBAC.
   - `componentes/Toast.jsx`, `Cargando.jsx`, `Confirmacion.jsx` — UI global.
4. **CSS:** `global.css` para estilos globales (portado de vanilla); `Modulo.css` en carpeta
   del módulo si es específico.
5. **Sesión:** `SesionContexto` + `useSesion()` — sessionStorage.invoxa_session (mismo contrato).
6. **Cada fetch → `credentials: 'include'` en `api.js` centralmente.** No repetir en componentes.
7. **Manejo de 401:** `api.js` lo hace automáticamente; componentes NO necesitan validar.
8. **Idioma español** en identificadores, strings, comentarios.

## Procedimientos de trabajo

| Tarea | Cómo hacerlo |
|---|---|
| Agregar una página/módulo nuevo | 1. Crear carpeta `src/paginas/<nombre>/`. 2. `<Nombre>.jsx` (componente principal) + `<Nombre>.css` (estilos propios). 3. Agregar ruta en `App.jsx` con `React.lazy()`. 4. Agregar entrada en sidemenu (`Sidemenu.jsx`). 5. Verificar con `npm run dev`. |
| Agregar un modal a un módulo existente | 1. Nuevo archivo `Modal<Nombre>.jsx` en carpeta del módulo. 2. Agregar estado `[<nombre>Abierto, set<Nombre>Abierto]` al orquestador. 3. Pasar props al modal: `abierto`/`onCerrar`/`onGuardar`. 4. Conectar evento que abre (`button onClick`). |
| Usar sesión | `const { sesion } = useSesion();` → acceso a `sesion.num`, `sesion.rol_codigo`, etc. |
| Llamar a la API | `const { cargando, error, ejecutar } = useApi();` → `await ejecutar(() => obtener(Endpoints.facturas))`. |
| Mostrar toast/confirmar | `import { mostrarToast } from '@/componentes/Toast';` → `mostrarToast('Guardado', 'exito')`. |
| Descargar archivo | `import { descargarArchivo } from '@/servicios/descargas';` → `descargarArchivo('/facturas/1/descargar-xml/', 'factura.xml', 'No se encontró el archivo')`. |
| RBAC en UI | `const { tieneRol } = useRol(); if (!tieneRol(['ADM'])) return null;` |
| Agregar ícono/imagen | Guardar en `src/assets/iconos/<módulo>/` o `iconos/comunes/`. Crear/actualizar `index.js` del directorio. Importar: `import { iconoNombre } from '@/assets/iconos/comunes'`. |

## Verificación obligatoria antes de reportar

- **`npm run build` sin errores.** Genera `dist/` y reporta tamaño de chunks. Si la app
  excede ~500 kB (minificado), considerar code-splitting adicional.
- **`npm run dev` levanta en `http://localhost:5173`.** Navega por las páginas con backend
  corriendo (localhost:8000). Verifica que no hay 401/red inesperados.
- **Backend debe estar corriendo.** Sin `python manage.py runserver` arriba, los fetches
  fallan (404 o CORS/red).
- **Sesión en storage:** abre DevTools → Application → sessionStorage → verifica
  `invoxa_session` existe tras login exitoso.
- **Si agregaste async/fetch:** usa `useApi()` hook; no fetch raw en componentes.
- **Si agregaste un módulo nuevo:** check en sidemenu que aparece, RBAC funciona (oculto
  para roles no permitidos), rutas protegidas rechaza sin sesión (redirige a login).
