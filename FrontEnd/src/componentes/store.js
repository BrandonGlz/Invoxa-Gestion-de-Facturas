// Store mínimo propio (sin librerías nuevas) para que módulos que NO son
// componentes de React (servicios/descargas.js, servicios/api.js) puedan
// disparar UI global (toasts, overlay de carga) de forma imperativa, igual
// que el frontend viejo llamaba a mostrarToast()/mostrarCargando() desde
// cualquier archivo. Los componentes que renderizan esa UI se suscriben con
// useSyncExternalStore (hook nativo de React, pensado justo para esto).
export function crearStore(estadoInicial) {
    let estado = estadoInicial;
    const listeners = new Set();

    return {
        obtenerEstado: () => estado,
        actualizar(actualizador) {
            estado = typeof actualizador === 'function' ? actualizador(estado) : actualizador;
            listeners.forEach((listener) => listener());
        },
        suscribir(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    };
}
