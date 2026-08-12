// Js/Escapar.js — escape centralizado de datos que vienen de la API antes de
// interpolarlos en plantillas innerHTML (hallazgo C3 de la auditoría).
// Patrón inverso al de header.js (createElement + textContent): se usa en los
// módulos que arman filas/tarjetas con plantillas de string.

export function escaparHtml(valor) {
    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Para atributos value="...": escape pensado para sacar texto dentro de un
// atributo entre comillas dobles.
export function escaparAtributo(valor) {
    return String(valor ?? "").replace(/"/g, "&quot;");
}