// Js/Fechas.js — helper único de formato de fechas.
//
// El backend sirve TIMESTAMP sin designador de zona (TZ=UTC en Postgres y en
// Django); si el string no trae Z/offset hay que agregarlo antes de new Date()
// para que el navegador lo interprete como UTC y no como hora local. Antes ese
// arreglo estaba copiado en historial.js y usuarios.js, con una tercera versión
// distinta (y sin arreglo) en facturas.js.

// "2026-08-11": una columna DATE, sin hora. No lleva ajuste de zona.
const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Termina en Z o en un offset (+05:30, -0600).
const TRAE_ZONA_HORARIA = /[zZ]$|[+-]\d{2}:?\d{2}$/;

function _aFecha(valor) {
    if (!valor) return null;

    const texto = String(valor).trim();
    if (!texto) return null;

    // Una fecha sin hora se construye en hora local a propósito: tratarla como
    // medianoche UTC la correría un día hacia atrás en cualquier zona al oeste
    // de Greenwich (una factura del 1 de agosto se vería como del 31 de julio).
    if (SOLO_FECHA.test(texto)) {
        const [anio, mes, dia] = texto.split("-").map(Number);
        return new Date(anio, mes - 1, dia);
    }

    // Algunos drivers separan fecha y hora con espacio en vez de "T".
    const normalizado = texto.replace(" ", "T");
    const fecha = new Date(
        TRAE_ZONA_HORARIA.test(normalizado) ? normalizado : `${normalizado}Z`
    );
    return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function _pad(n) {
    return String(n).padStart(2, "0");
}

// "2026-08-11" — el formato de las columnas de fecha en las tablas.
export function formatearFechaTabla(valor) {
    const fecha = _aFecha(valor);
    if (!fecha) return "";
    return `${fecha.getFullYear()}-${_pad(fecha.getMonth() + 1)}-${_pad(fecha.getDate())}`;
}

// "11/08/2026" — formato largo para fichas de detalle.
export function formatearFechaDetalle(valor) {
    const fecha = _aFecha(valor);
    if (!fecha) return "";
    return fecha.toLocaleDateString("es-MX", { year: "numeric", month: "2-digit", day: "2-digit" });
}

// "2026-08-11 14:30" — fecha y hora ordenables, para listados cronológicos.
export function formatearFechaHora(valor) {
    const fecha = _aFecha(valor);
    if (!fecha) return "";
    return `${fecha.getFullYear()}-${_pad(fecha.getMonth() + 1)}-${_pad(fecha.getDate())} ` +
           `${_pad(fecha.getHours())}:${_pad(fecha.getMinutes())}`;
}

// "11/08/2026 02:30 p.m." — fecha y hora en formato local, con "Nunca" como
// texto por defecto (el último acceso de un usuario que jamás entró).
export function formatearFechaHoraLocal(valor, textoVacio = "Nunca") {
    const fecha = _aFecha(valor);
    if (!fecha) return textoVacio;

    const fechaTexto = fecha.toLocaleDateString("es-MX", { year: "numeric", month: "2-digit", day: "2-digit" });
    const horaTexto = fecha.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
    return `${fechaTexto} ${horaTexto}`;
}
