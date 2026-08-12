// Overlay de carga global para operaciones asíncronas visibles (descargas).
// Mismo patrón de contenedor dinámico que Alertas.js.

function obtenerOverlayCargando() {
    let overlay = document.getElementById('invoxa-cargando-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'invoxa-cargando-overlay';
        overlay.className = 'invoxa-cargando-overlay';

        const spinner = document.createElement('div');
        spinner.className = 'invoxa-cargando-spinner';

        const texto = document.createElement('span');
        texto.className = 'invoxa-cargando-texto';
        texto.id = 'invoxa-cargando-texto';

        overlay.appendChild(spinner);
        overlay.appendChild(texto);
        document.body.appendChild(overlay);
    }
    return overlay;
}

// Contador para soportar llamadas concurrentes/anidadas sin ocultar el
// overlay antes de tiempo si hay más de una descarga en curso.
let contadorCargando = 0;

export function mostrarCargando(mensaje = 'Descargando…') {
    // Un DOM inesperado no debe dejar el contador fuera de sincronía ni
    // tumbar a quien llama (una descarga vale más que su overlay).
    try {
        const overlay = obtenerOverlayCargando();
        const texto = document.getElementById('invoxa-cargando-texto');
        if (texto) texto.textContent = mensaje;
        contadorCargando++;
        overlay.classList.add('invoxa-cargando-visible');
    } catch (error) {
        console.error('No se pudo mostrar el overlay de carga:', error);
    }
}

export function ocultarCargando() {
    try {
        contadorCargando = Math.max(0, contadorCargando - 1);
        if (contadorCargando === 0) {
            const overlay = document.getElementById('invoxa-cargando-overlay');
            if (overlay) overlay.classList.remove('invoxa-cargando-visible');
        }
    } catch (error) {
        console.error('No se pudo ocultar el overlay de carga:', error);
    }
}
