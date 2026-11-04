// Modal reutilizable controlado por estado (prop `abierto`), que reemplaza el
// trío abrirModalX/cerrarModalX/configurarModalX del frontend viejo (ver
// OldFrontEnd/Components/facturas/Methods/facturas.js). El markup y las
// clases son las mismas (invoxa-modal-overlay / invoxa-modal-abierto /
// invoxa-modal-card / invoxa-modal-cerrar), así que reutiliza el CSS de
// estilos/global.css tal cual.
//
// Uso:
//   <Modal abierto={mostrando} onCerrar={() => setMostrando(false)} claseCard="invoxa-modal-card-form">
//     ...contenido...
//   </Modal>
export default function Modal({ abierto, onCerrar, claseCard = '', children, etiquetaCerrar = 'Cerrar' }) {
    if (!abierto) return null;

    return (
        <div
            className="invoxa-modal-overlay invoxa-modal-abierto"
            onClick={(e) => {
                // Igual que el original: clic fuera de la tarjeta cierra el modal.
                if (e.target === e.currentTarget) onCerrar?.();
            }}
        >
            <div className={`invoxa-modal-card ${claseCard}`.trim()}>
                <button
                    type="button"
                    className="invoxa-modal-cerrar"
                    aria-label={etiquetaCerrar}
                    onClick={() => onCerrar?.()}
                >
                    &times;
                </button>
                {children}
            </div>
        </div>
    );
}
