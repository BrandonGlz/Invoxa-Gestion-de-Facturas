// Cliente HTTP central. Reemplaza el patrón repetido en 8 componentes del
// frontend viejo (facturas.js, proveedores.js, usuarios.js, reportes.js,
// perfil.js, configuracion.js, dashboard.js, historial.js): cada uno traía
// su propia función `peticionJson`/`consumirApi` con el mismo cuerpo. Aquí
// vive UNA sola vez.
//
// Reglas que conserva del original:
// - SIEMPRE credentials: 'include' (manda la cookie de sesión de Django).
// - 401 -> limpia sessionStorage.invoxa_session y redirige a login. Se hace
//   con una navegación dura (window.location) porque este módulo no es un
//   componente de React y no tiene acceso al router; es el mismo mecanismo
//   que usaba el frontend viejo (window.location.replace).
// - Los mensajes de error de negocio (400/403/404) se muestran tal cual; los
//   5xx se reemplazan por un mensaje genérico (ver servicios/errores.js),
//   porque pueden traer una traza interna del backend.
// - multipart/form-data (pago de facturas, carga de XML) NO fuerza
//   Content-Type: el navegador arma el boundary solo si se le pasa un
//   FormData como body.

import { URL_API } from '../config/entorno.js';
import { mensajeErrorSeguro } from './errores.js';

const CLAVE_SESION = 'invoxa_session';
const RUTA_LOGIN = '/login';

function construirUrl(ruta) {
    // `ruta` ya viene relativa (ver servicios/endpoints.js), ej. '/facturas/'.
    if (/^https?:\/\//i.test(ruta)) return ruta;
    return `${URL_API}${ruta.startsWith('/') ? ruta : `/${ruta}`}`;
}

function manejarSesionExpirada() {
    sessionStorage.removeItem(CLAVE_SESION);
    if (window.location.pathname !== RUTA_LOGIN) {
        window.location.assign(RUTA_LOGIN);
    }
}

/**
 * Función central de peticiones. Arma la URL absoluta desde VITE_API_URL,
 * agrega credentials:'include' siempre, y maneja 401 de forma uniforme.
 *
 * `opciones.body` puede ser un FormData (pago, carga de XML): en ese caso NO
 * se manda Content-Type, para que el navegador ponga el boundary correcto.
 *
 * `opciones.esAutenticacion` (login/recuperar-password/actualizar-password):
 * esos endpoints responden 401 como resultado de negocio normal (credencial
 * inválida), no como sesión expirada — con esta bandera el 401 se deja pasar
 * al manejo genérico de abajo (mensaje real del backend) en vez de disparar
 * el interceptor global que limpia sesión y redirige a login.
 */
export async function peticion(ruta, opciones = {}) {
    const url = construirUrl(ruta);
    const esFormData = opciones.body instanceof FormData;
    const { esAutenticacion, ...opcionesFetch } = opciones;

    const cabeceras = esFormData
        ? { ...(opcionesFetch.headers || {}) }
        : { 'Content-Type': 'application/json', ...(opcionesFetch.headers || {}) };

    const respuesta = await fetch(url, {
        ...opcionesFetch,
        headers: cabeceras,
        credentials: 'include',
    });

    if (respuesta.status === 401 && !esAutenticacion) {
        manejarSesionExpirada();
        throw new Error('Tu sesión expiró.');
    }

    // Respuestas sin cuerpo (204, o un 200 que de verdad no trae nada) no
    // intentan parsear JSON.
    if (respuesta.status === 204) {
        return null;
    }

    const tipoContenido = respuesta.headers.get('content-type') || '';
    if (!tipoContenido.includes('application/json')) {
        if (!respuesta.ok) {
            throw new Error(mensajeErrorSeguro(
                respuesta.status,
                `El servidor respondió con estado ${respuesta.status} y no devolvió JSON.`,
            ));
        }
        // Descargas de archivo (blob) u otras respuestas no-JSON exitosas:
        // se devuelve la Response cruda para que quien llama decida (ver
        // servicios/descargas.js, que hace su propio fetch para blobs).
        return respuesta;
    }

    const datos = await respuesta.json();

    if (!respuesta.ok) {
        throw new Error(mensajeErrorSeguro(respuesta.status, datos.error));
    }

    return datos;
}

// ---- Helpers por verbo, para no repetir { method, body: JSON.stringify(...) } ----

export function obtener(ruta, opciones = {}) {
    return peticion(ruta, { ...opciones, method: 'GET' });
}

export function enviar(ruta, cuerpo, opciones = {}) {
    const esFormData = cuerpo instanceof FormData;
    return peticion(ruta, {
        ...opciones,
        method: 'POST',
        body: esFormData ? cuerpo : JSON.stringify(cuerpo ?? {}),
    });
}

export function parchar(ruta, cuerpo, opciones = {}) {
    const esFormData = cuerpo instanceof FormData;
    return peticion(ruta, {
        ...opciones,
        method: 'PATCH',
        body: esFormData ? cuerpo : JSON.stringify(cuerpo ?? {}),
    });
}

export function eliminar(ruta, opciones = {}) {
    return peticion(ruta, { ...opciones, method: 'DELETE' });
}
