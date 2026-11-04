// Lee la configuración de entorno inyectada por Vite (variables VITE_*) y
// expone constantes listas para usar en el resto de la app.
//
// En desarrollo, Vite lee `.env.local` (no versionado); `.env.example`
// documenta qué variables existen. Si falta VITE_API_URL, se usa el mismo
// valor por defecto que traía el frontend viejo hardcodeado en cada
// componente (http://localhost:8000/api), para que el proyecto arranque sin
// configuración extra en una máquina nueva.

const URL_API_POR_DEFECTO = 'http://localhost:8000/api';

// Sin barra final: endpoints.js arma cada ruta con su propio '/' inicial.
export const URL_API = (import.meta.env.VITE_API_URL || URL_API_POR_DEFECTO).replace(/\/+$/, '');

// Clave de sessionStorage donde vive la sesión completa (objeto del login).
// Mismo contrato que el frontend viejo: no cambiar este nombre.
export const CLAVE_SESION = 'invoxa_session';

// Intervalo del polling de notificaciones del header (ver header.js viejo).
export const INTERVALO_POLLING_NOTIFICACIONES_MS = 45000;
