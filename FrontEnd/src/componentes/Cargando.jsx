// Portado de OldFrontEnd/Js/Cargando.js. Overlay de carga global para
// operaciones asíncronas visibles (descargas). Se monta UNA vez en el
// Layout; cualquier módulo (componente o plano) dispara
// mostrarCargando()/ocultarCargando() igual que antes.
import { useSyncExternalStore } from 'react';
import { crearStore } from './store.js';

// Contador para soportar llamadas concurrentes/anidadas sin ocultar el
// overlay antes de tiempo si hay más de una descarga en curso.
const store = crearStore({ contador: 0, mensaje: 'Descargando…' });

export function mostrarCargando(mensaje = 'Descargando…') {
    try {
        store.actualizar((estado) => ({ contador: estado.contador + 1, mensaje }));
    } catch (error) {
        console.error('No se pudo mostrar el overlay de carga:', error);
    }
}

export function ocultarCargando() {
    try {
        store.actualizar((estado) => ({ ...estado, contador: Math.max(0, estado.contador - 1) }));
    } catch (error) {
        console.error('No se pudo ocultar el overlay de carga:', error);
    }
}

export default function Cargando() {
    const estado = useSyncExternalStore(store.suscribir, store.obtenerEstado);
    const visible = estado.contador > 0;

    return (
        <div
            id="invoxa-cargando-overlay"
            className={`invoxa-cargando-overlay${visible ? ' invoxa-cargando-visible' : ''}`}
        >
            <div className="invoxa-cargando-spinner" />
            <span className="invoxa-cargando-texto" id="invoxa-cargando-texto">
                {estado.mensaje}
            </span>
        </div>
    );
}
