// Portado de OldFrontEnd/Js/Errores.js sin cambios de comportamiento: mapea
// errores de fetch a un mensaje seguro para mostrar al usuario. Los mensajes
// de negocio (400/401/403/404) vienen pensados para mostrarse tal cual; un
// 500 puede traer una traza interna del backend (ej. un str(Exception) crudo)
// y no debe llegar al usuario.

export function mensajeErrorSeguro(status, mensajeBackend) {
    if (status >= 500) {
        return 'Ocurrió un error inesperado. Intenta de nuevo en unos minutos.';
    }
    return mensajeBackend || 'Ocurrió un error. Intenta de nuevo.';
}
