// Portado de OldFrontEnd/Components/reportes/Methods/reportes.js sin cambios
// de comportamiento: helpers compartidos entre Reportes.jsx, ModalGeneracion.jsx
// y ModalVistaPrevia.jsx (acceso defensivo a columnas de vistas SQL, formateo,
// generación de opciones de los <select> día/mes/hora, validación del rango
// mensual y el ordenamiento de la tabla de vista previa).

// Roles que pueden tocar la programación de reportes de nivel sistema (espejo
// de roles_permitidos en GenerarReporteSistemaView/ProgramarReporteSistemaView,
// ver Backend/2-estructura-backend.md).
export const ROLES_CONFIG_SISTEMA = ['ADM', 'GDA'];

export const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const MESES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

// Tope de filas que el backend promete devolver en la vista previa (ver
// vista_previa_reporte_svc.py); si `truncado` viene true, hay más allá de esto.
export const LIMITE_FILAS_VISTA_PREVIA = 500;

// ---- Acceso defensivo a columnas de VW_Reportes_List / VW_Proveedores_List ----
// Postgres pliega a minúsculas los nombres de columna SIN comillas dobles
// ("Numero_reporte" -> numero_reporte) pero respeta tal cual los que sí las
// llevan ("Nombre de reporte" se queda igual, con espacio). Las vistas mezclan
// ambos estilos (ver database/views.sql), así que se prueban las variantes.
export function obtenerCampo(objeto, ...claves) {
    for (const clave of claves) {
        if (objeto[clave] !== undefined && objeto[clave] !== null) return objeto[clave];
    }
    return '';
}

export const obtenerNumeroReporte = (r) => obtenerCampo(r, 'numero_reporte', 'Numero_reporte');
export const obtenerNombreReporte = (r) => obtenerCampo(r, 'Nombre de reporte', 'nombre_de_reporte');
export const obtenerProveedoresReporte = (r) => obtenerCampo(r, 'proveedores', 'Proveedores');
export const obtenerFechaReporte = (r) => obtenerCampo(r, 'Fecha de generación', 'fecha_de_generación');
export const obtenerMontoTotalReporte = (r) => obtenerCampo(r, 'Monto total', 'monto_total') || 0;
export const obtenerFacturasReporte = (r) => obtenerCampo(r, 'facturas', 'Facturas') || 0;

export const obtenerNumeroProveedor = (p) => obtenerCampo(p, 'numero_proveedor', 'Numero_proveedor');
export const obtenerNombreProveedor = (p) => obtenerCampo(p, 'nombre_proveedor', 'Nombre_proveedor');

export function formatearMoneda(valor) {
    return '$' + Number(valor || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

// ---- Opciones de los <select> día/mes/hora ----
// Selects propios (no <input type="date">/type="time">) a propósito: ver
// nota de "decisiones de UI deliberadas" en Reportes.jsx.

export function opcionesDia() {
    return Array.from({ length: 31 }, (_, i) => i + 1);
}

export function opcionesMes() {
    return MESES.map((nombre, indice) => ({ valor: indice + 1, nombre }));
}

export function opcionesHora12() {
    return Array.from({ length: 12 }, (_, i) => i + 1);
}

export function opcionesMinuto() {
    const minutos = [];
    for (let m = 0; m < 60; m += 5) minutos.push(m);
    return minutos;
}

export function valoresPorDefectoRango() {
    const hoy = new Date();
    const diaHoy = hoy.getDate();
    const mesHoy = hoy.getMonth() + 1;
    const mesSiguiente = (mesHoy % 12) + 1;
    return { desdeDia: diaHoy, desdeMes: mesHoy, hastaDia: diaHoy, hastaMes: mesSiguiente };
}

// El rango no puede abarcar más de un mes de diferencia. Se valida aquí Y
// TAMBIÉN en el backend (_validar_rango_un_mes en generar_reporte_svc.py) — la
// duplicación es intencional, no se quita de ningún lado.
export function validarRangoMensual({ desdeDia, desdeMes, hastaDia, hastaMes }) {
    const dd = parseInt(desdeDia, 10);
    const md = parseInt(desdeMes, 10);
    const dh = parseInt(hastaDia, 10);
    const mh = parseInt(hastaMes, 10);

    const diferenciaMeses = (mh - md + 12) % 12;

    if (diferenciaMeses > 1) {
        return 'El rango mensual no puede abarcar más de un mes de diferencia.';
    }
    if (diferenciaMeses === 0 && dh <= dd) {
        return 'Dentro del mismo mes, el día "hasta" debe ser posterior al día "desde".';
    }
    return null;
}

export function hora24Desde12({ horaH, horaM, horaAmPm }) {
    const hora12 = parseInt(horaH, 10);
    const minutos = parseInt(horaM, 10);
    let hora24 = hora12 % 12;
    if (horaAmPm === 'PM') hora24 += 12;
    return `${String(hora24).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;
}

export function formatearHora12(horaTexto) {
    if (!horaTexto) return '';
    const [horaStr, minutoStr] = horaTexto.split(':');
    let hora = parseInt(horaStr, 10);
    const ampm = hora >= 12 ? 'PM' : 'AM';
    hora = hora % 12 || 12;
    return `${String(hora).padStart(2, '0')}:${minutoStr} ${ampm}`;
}

export function redondearMinuto(minuto) {
    return Math.round(minuto / 5) * 5 % 60;
}

export function capitalizar(texto) {
    if (!texto) return '';
    return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// ---- Ordenamiento de la tabla de vista previa ----
// Ciclo de 3 estados por columna: asc -> desc -> restaurar (sin orden). El
// tipo de columna se decide por el CONTENIDO real (no por el nombre del
// encabezado): numérico si todos los valores no vacíos parsean como número,
// fecha si todos parsean como fecha, texto en cualquier otro caso.

// Una celda vacía/null siempre va al final, tanto en ascendente como en
// descendente (ver compararCeldas).
export function celdaVacia(valor) {
    return valor === null || valor === undefined || String(valor).trim() === '';
}

// Quita separador de miles y símbolo de moneda antes de intentar parsear como
// número (la columna "Monto" viene formateada tipo "$1,234.56").
function limpiarNumero(valor) {
    return String(valor).trim().replace(/[$,\s]/g, '');
}

function esNumero(valor) {
    const limpio = limpiarNumero(valor);
    return limpio !== '' && /^-?\d+(\.\d+)?$/.test(limpio);
}

function aNumero(valor) {
    return parseFloat(limpiarNumero(valor));
}

// Formato real que manda el backend: "2026-07-19 00:00:00" (o solo la fecha).
function esFecha(valor) {
    const texto = String(valor).trim();
    if (!/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}:\d{2})?$/.test(texto)) return false;
    return !isNaN(new Date(texto.replace(' ', 'T')).getTime());
}

function aFecha(valor) {
    return new Date(String(valor).trim().replace(' ', 'T')).getTime();
}

export function detectarTipoColumna(filas, indiceColumna) {
    const valores = filas.map((fila) => fila[indiceColumna]).filter((v) => !celdaVacia(v));
    if (valores.length === 0) return 'texto';
    if (valores.every(esNumero)) return 'numero';
    if (valores.every(esFecha)) return 'fecha';
    return 'texto';
}

export function compararCeldas(a, b, direccion, tipo) {
    const aVacio = celdaVacia(a);
    const bVacio = celdaVacia(b);
    if (aVacio && bVacio) return 0;
    if (aVacio) return 1;
    if (bVacio) return -1;

    let resultado;
    if (tipo === 'numero') {
        resultado = aNumero(a) - aNumero(b);
    } else if (tipo === 'fecha') {
        resultado = aFecha(a) - aFecha(b);
    } else {
        resultado = String(a).localeCompare(String(b), 'es', { sensitivity: 'base' });
    }
    return direccion === 'desc' ? -resultado : resultado;
}
