// Reemplaza alert()/confirm() nativos del navegador por UI propia de Invoxa,
// para no bloquear la pestaña con diálogos del navegador.
// Construye el DOM con createElement/textContent (nunca innerHTML) porque el
// mensaje que se muestra suele incluir texto de error del servidor.

function obtenerContenedorToasts() {
    let contenedor = document.getElementById('invoxa-toast-contenedor');
    if (!contenedor) {
        contenedor = document.createElement('div');
        contenedor.id = 'invoxa-toast-contenedor';
        contenedor.className = 'invoxa-toast-contenedor';
        document.body.appendChild(contenedor);
    }
    return contenedor;
}

// Notificación flotante que se cierra sola. Úsalo para todo lo que antes
// era alert() (errores, validaciones, confirmaciones de éxito).
// tipo: 'info' | 'exito' | 'error'
export function mostrarToast(mensaje, tipo = 'info', duracionMs = 4500) {
    const contenedor = obtenerContenedorToasts();

    const toast = document.createElement('div');
    toast.className = `invoxa-toast invoxa-toast-${tipo}`;

    const textoMensaje = document.createElement('span');
    textoMensaje.className = 'invoxa-toast-mensaje';
    textoMensaje.textContent = mensaje;

    const botonCerrar = document.createElement('button');
    botonCerrar.type = 'button';
    botonCerrar.className = 'invoxa-toast-cerrar';
    botonCerrar.setAttribute('aria-label', 'Cerrar');
    botonCerrar.textContent = '×';

    toast.appendChild(textoMensaje);
    toast.appendChild(botonCerrar);

    const quitar = () => {
        toast.classList.remove('invoxa-toast-visible');
        setTimeout(() => toast.remove(), 200);
    };

    botonCerrar.addEventListener('click', quitar);
    contenedor.appendChild(toast);

    // Un frame después de insertarlo, para que la transición de entrada se vea.
    requestAnimationFrame(() => toast.classList.add('invoxa-toast-visible'));

    setTimeout(quitar, duracionMs);
}

// Diálogo de confirmación (Aceptar/Cancelar) para reemplazar confirm().
// A diferencia del toast, sí bloquea la interacción porque requiere una decisión.
// Devuelve una Promise<boolean>.
export function mostrarConfirmacion(mensaje, opciones = {}) {
    const {
        titulo = '¿Estás seguro?',
        textoAceptar = 'Aceptar',
        textoCancelar = 'Cancelar',
    } = opciones;

    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.className = 'invoxa-modal-overlay invoxa-modal-abierto';

        const card = document.createElement('div');
        card.className = 'invoxa-modal-card invoxa-confirm-card';

        const elTitulo = document.createElement('h2');
        elTitulo.className = 'invoxa-form-titulo';
        elTitulo.textContent = titulo;

        const elMensaje = document.createElement('p');
        elMensaje.className = 'invoxa-confirm-mensaje';
        elMensaje.textContent = mensaje;

        const acciones = document.createElement('div');
        acciones.className = 'invoxa-form-acciones';

        const botonCancelar = document.createElement('button');
        botonCancelar.type = 'button';
        botonCancelar.className = 'invoxa-btn invoxa-btn-secondary';
        botonCancelar.textContent = textoCancelar;

        const botonAceptar = document.createElement('button');
        botonAceptar.type = 'button';
        botonAceptar.className = 'invoxa-btn invoxa-btn-danger';
        botonAceptar.textContent = textoAceptar;

        acciones.appendChild(botonCancelar);
        acciones.appendChild(botonAceptar);
        card.appendChild(elTitulo);
        card.appendChild(elMensaje);
        card.appendChild(acciones);
        overlay.appendChild(card);

        const cerrar = (resultado) => {
            overlay.remove();
            resolve(resultado);
        };

        botonAceptar.addEventListener('click', () => cerrar(true));
        botonCancelar.addEventListener('click', () => cerrar(false));
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) cerrar(false);
        });

        document.body.appendChild(overlay);
    });
}
