// Portado de OldFrontEnd/Js/Alertas.js (mostrarConfirmacion). Reemplaza
// confirm() del navegador. A diferencia del toast, sí bloquea la interacción
// porque requiere una decisión. Se monta UNA vez en el Layout;
// mostrarConfirmacion(mensaje, opciones) devuelve una Promise<boolean> igual
// que antes.
import { useSyncExternalStore } from 'react';
import { crearStore } from './store.js';

// Solo puede haber una confirmación visible a la vez (igual que el original,
// que agregaba un overlay nuevo al body por cada llamada; aquí se simplifica
// a un solo slot porque en la práctica nunca se apilan).
const store = crearStore(null); // null | { mensaje, titulo, textoAceptar, textoCancelar, resolver }

export function mostrarConfirmacion(mensaje, opciones = {}) {
    const {
        titulo = '¿Estás seguro?',
        textoAceptar = 'Aceptar',
        textoCancelar = 'Cancelar',
    } = opciones;

    return new Promise((resolve) => {
        store.actualizar({
            mensaje,
            titulo,
            textoAceptar,
            textoCancelar,
            resolver: resolve,
        });
    });
}

function cerrar(resultado) {
    const actual = store.obtenerEstado();
    if (actual) actual.resolver(resultado);
    store.actualizar(null);
}

export default function Confirmacion() {
    const estado = useSyncExternalStore(store.suscribir, store.obtenerEstado);

    if (!estado) return null;

    return (
        <div
            className="invoxa-modal-overlay invoxa-modal-abierto"
            onClick={(e) => { if (e.target === e.currentTarget) cerrar(false); }}
        >
            <div className="invoxa-modal-card invoxa-confirm-card">
                <h2 className="invoxa-form-titulo">{estado.titulo}</h2>
                <p className="invoxa-confirm-mensaje">{estado.mensaje}</p>
                <div className="invoxa-form-acciones">
                    <button
                        type="button"
                        className="invoxa-btn invoxa-btn-secondary"
                        onClick={() => cerrar(false)}
                    >
                        {estado.textoCancelar}
                    </button>
                    <button
                        type="button"
                        className="invoxa-btn invoxa-btn-danger"
                        onClick={() => cerrar(true)}
                    >
                        {estado.textoAceptar}
                    </button>
                </div>
            </div>
        </div>
    );
}
