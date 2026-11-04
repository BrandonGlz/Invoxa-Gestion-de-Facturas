// Constantes y helpers compartidos entre Facturas.jsx y sus modales.
// Portado de OldFrontEnd/Components/facturas/Methods/facturas.js sin cambios
// de comportamiento (ver ese archivo para el original en vanilla JS).

export const TAMANO_PAGINA = 50;

// Traduce el value del <select> de estado (nombre visible) al código que
// espera el backend en el query param `estado` (ver ESTADOS_VALIDOS en
// facturas/services/view_facturas_svc.py). El <select> del toolbar solo
// ofrece Recibida/Autorizada/Pagada — "Rechazada" no es una opción ahí,
// igual que en el original.
export const CODIGOS_ESTADO = {
    Recibida: 'REC',
    Autorizada: 'AUT',
    Rechazada: 'REA',
    Pagada: 'PAG',
};

// Clase CSS del badge de color según el nombre (descripción) del estado.
export const BADGE_POR_ESTADO = {
    Recibida: 'invoxa-badge-recibida',
    Autorizada: 'invoxa-badge-autorizada',
    'Pendiente de pago': 'invoxa-badge-pendiente',
    Pagada: 'invoxa-badge-pagado',
    Rechazada: 'invoxa-badge-rechazada',
    Vencida: 'invoxa-badge-vencida',
};

// Roles que pueden disparar cada acción sobre una factura. Solo controlan qué
// se pinta: la validación de verdad la hace el backend en cada endpoint
// (core/permisos.py, TieneRolPermitido).
export const ROLES_AUTORIZAR = ['ADM', 'GGL', 'GDA'];
export const ROLES_PAGAR = ['ADM', 'CPP'];
export const ROLES_RECHAZAR = ['ADM', 'GGL'];
export const ROLES_CARGAR_FACTURA = ['ADM', 'GGL', 'GDA'];

// Lee el primer valor presente entre varias claves posibles. VW_Facturas
// devuelve columnas con nombre "bonito" (con espacios/mayúsculas, ej.
// "Fecha de emisión"); se conserva el fallback del original por si el shape
// cambiara entre listado y otras fuentes.
export function obtenerCampo(objeto, ...claves) {
    for (const clave of claves) {
        if (objeto[clave] !== undefined && objeto[clave] !== null) {
            return objeto[clave];
        }
    }
    return '';
}

export function obtenerCodigo(factura) {
    return obtenerCampo(factura, 'factura', 'codigo', 'num');
}

export function obtenerFechaEmision(factura) {
    return obtenerCampo(factura, 'Fecha de emisión', 'fecha_emision');
}

export function obtenerLimitePago(factura) {
    return obtenerCampo(factura, 'Limite de pago', 'limite_pago');
}

export function obtenerTotal(factura) {
    return obtenerCampo(factura, 'Monto a pagar', 'total') || 0;
}

export function obtenerEstado(factura) {
    return obtenerCampo(factura, 'estado');
}

export function obtenerNombreProveedor(factura) {
    return obtenerCampo(factura, 'proveedor');
}

// "12450" -> "$12,450.00"
export function formatearMoneda(valor) {
    return '$' + Number(valor || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

// Compara fechas en formato "YYYY-MM-DD": la comparación de strings ya
// respeta el orden cronológico en ese formato.
export function dentroDeRango(fecha, desde, hasta) {
    if (!fecha) return false;
    if (desde && fecha < desde) return false;
    if (hasta && fecha > hasta) return false;
    return true;
}
