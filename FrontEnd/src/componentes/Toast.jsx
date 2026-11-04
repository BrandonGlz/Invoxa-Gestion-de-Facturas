// Portado de OldFrontEnd/Js/Alertas.js (mostrarToast). Reemplaza alert() del
// navegador por UI propia de Invoxa, para no bloquear la pestaña.
//
// Se monta UNA vez en el Layout; el resto de la app dispara toasts llamando a
// la función exportada `mostrarToast(mensaje, tipo)` desde cualquier lugar
// (componente o módulo plano), igual que antes se importaba de Js/Alertas.js.
import { useSyncExternalStore } from 'react';
import { crearStore } from './store.js';

const store = crearStore([]); // lista de { id, mensaje, tipo, visible }
let contador = 0;

function quitar(id) {
    // Primero se marca invisible (dispara la transición de salida en CSS) y
    // 200ms después se retira del array, igual que el toast.remove() del
    // original tras la transición.
    store.actualizar((toasts) => toasts.map((t) => (t.id === id ? { ...t, visible: false } : t)));
    setTimeout(() => {
        store.actualizar((toasts) => toasts.filter((t) => t.id !== id));
    }, 200);
}

// tipo: 'info' | 'exito' | 'error'
export function mostrarToast(mensaje, tipo = 'info', duracionMs = 4500) {
    const id = ++contador;
    store.actualizar((toasts) => [...toasts, { id, mensaje, tipo, visible: false }]);

    // Un frame después de insertarlo, para que la transición de entrada se vea.
    requestAnimationFrame(() => {
        store.actualizar((toasts) => toasts.map((t) => (t.id === id ? { ...t, visible: true } : t)));
    });

    setTimeout(() => quitar(id), duracionMs);
}

export default function Toast() {
    const toasts = useSyncExternalStore(store.suscribir, store.obtenerEstado);

    if (toasts.length === 0) return null;

    return (
        <div className="invoxa-toast-contenedor" id="invoxa-toast-contenedor">
            {toasts.map((t) => (
                <div
                    key={t.id}
                    className={`invoxa-toast invoxa-toast-${t.tipo}${t.visible ? ' invoxa-toast-visible' : ''}`}
                >
                    <span className="invoxa-toast-mensaje">{t.mensaje}</span>
                    <button
                        type="button"
                        className="invoxa-toast-cerrar"
                        aria-label="Cerrar"
                        onClick={() => quitar(t.id)}
                    >
                        ×
                    </button>
                </div>
            ))}
        </div>
    );
}
