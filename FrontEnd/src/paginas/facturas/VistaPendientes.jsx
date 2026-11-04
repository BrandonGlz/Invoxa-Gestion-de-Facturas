// Portado de la sección "XML pendientes" de
// OldFrontEnd/Components/facturas/Methods/facturas.js. Vista alterna dentro
// de Facturas, activada por el query param ?vista=pendientes que manda
// Sidemenu (antes era un flag en sessionStorage leído solo al montar).
import { formatearFechaTabla } from '../../servicios/fechas.js';
import { iconoDescargar } from '@/assets/iconos/comunes/index.js';

export default function VistaPendientes({ pendientes, onDescargar, onDescartar }) {
    return (
        <div className="invoxa-card invoxa-facturas-fondo">
            <div className="invoxa-tabla-silueta invoxa-facturas-tabla-silueta">
                <table className="invoxa-tabla">
                    <thead>
                        <tr>
                            <th>Remitente</th>
                            <th>Asunto</th>
                            <th>Fecha</th>
                            <th>Motivo</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {pendientes.length === 0 ? (
                            <tr className="invoxa-tabla-vacio">
                                <td colSpan={5}>No hay facturas pendientes de revisión.</td>
                            </tr>
                        ) : (
                            pendientes.map((p) => (
                                <tr key={p.num}>
                                    <td>{p.remitente}</td>
                                    <td>{p.asunto}</td>
                                    <td>{formatearFechaTabla(p.fecha_recepcion)}</td>
                                    <td>{p.motivo_error}</td>
                                    <td>
                                        <div className="invoxa-acciones-celda">
                                            <button
                                                className="invoxa-btn-accion invoxa-btn-secondary"
                                                type="button"
                                                onClick={() => onDescargar(p.num)}
                                            >
                                                <img src={iconoDescargar} alt="descargar" />
                                            </button>
                                            <button
                                                className="invoxa-btn-accion invoxa-btn-rechazar"
                                                type="button"
                                                aria-label="Descartar"
                                                onClick={() => onDescartar(p.num)}
                                            >
                                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <line x1="6" y1="6" x2="18" y2="18" />
                                                    <line x1="18" y1="6" x2="6" y2="18" />
                                                </svg>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
