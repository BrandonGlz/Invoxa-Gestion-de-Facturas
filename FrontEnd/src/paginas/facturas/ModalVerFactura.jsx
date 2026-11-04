// Portado de la sección "Modal: ver detalle de una factura" de
// OldFrontEnd/Components/facturas/Methods/facturas.js. El receptor SIEMPRE
// viene vacío desde el backend (Invoxa es el receptor fijo del CFDI y no se
// guarda en BD) — no es un error, se muestra "—" igual que el original.
import Modal from '../../componentes/Modal.jsx';
import { formatearMoneda } from './utilidadesFacturas.js';

function IconoDocumento() {
    return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
            <path d="M14 3v5h5" />
        </svg>
    );
}

export default function ModalVerFactura({ abierto, detalle, onCerrar, onDescargarPdf, onDescargarXml, onDescargarComprobante }) {
    if (!detalle) {
        return <Modal abierto={abierto} onCerrar={onCerrar} claseCard="invoxa-modal-card-detalle" />;
    }

    const conceptos = detalle.conceptos || [];
    const sinArchivos = !detalle.tiene_pdf && !detalle.tiene_xml && !detalle.tiene_comprobante;
    const tienePagoInfo = Boolean(detalle.tiene_comprobante && detalle.pago_usuario_nombre);
    const tieneJustificacion = Boolean(detalle.pago_justificacion);

    return (
        <Modal abierto={abierto} onCerrar={onCerrar} claseCard="invoxa-modal-card-detalle">
            <div className="invoxa-det-cuerpo">
                <div className="invoxa-det-izq">
                    <div className="invoxa-det-partes">
                        {/* Emisor */}
                        <div className="invoxa-det-parte">
                            <span className="invoxa-det-parte-icono invoxa-det-parte-icono--emisor">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="4" y="3" width="16" height="18" rx="1.5" />
                                    <line x1="8" y1="7" x2="10" y2="7" />
                                    <line x1="14" y1="7" x2="16" y2="7" />
                                    <line x1="8" y1="11" x2="10" y2="11" />
                                    <line x1="14" y1="11" x2="16" y2="11" />
                                    <path d="M10 21v-4h4v4" />
                                </svg>
                            </span>
                            <div className="invoxa-det-parte-info">
                                <span className="invoxa-det-parte-titulo">Emisor</span>
                                <strong>{detalle.emisor_nombre || '—'}</strong>
                                <span className="invoxa-det-parte-dato">{detalle.emisor_rfc ? 'RFC: ' + detalle.emisor_rfc : ''}</span>
                                <span className="invoxa-det-parte-dato">{detalle.emisor_correo || ''}</span>
                            </div>
                        </div>

                        {/* Receptor: siempre es Invoxa (datos de CONFIGURACION_SISTEMA). */}
                        <div className="invoxa-det-parte">
                            <span className="invoxa-det-parte-icono invoxa-det-parte-icono--receptor">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                    <circle cx="12" cy="8" r="3.5" />
                                    <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
                                </svg>
                            </span>
                            <div className="invoxa-det-parte-info">
                                <span className="invoxa-det-parte-titulo">Receptor</span>
                                <strong>{detalle.receptor_nombre || '—'}</strong>
                                <span className="invoxa-det-parte-dato">{detalle.receptor_rfc ? 'RFC: ' + detalle.receptor_rfc : ''}</span>
                                <span className="invoxa-det-parte-dato">{detalle.receptor_correo || ''}</span>
                            </div>
                        </div>
                    </div>

                    <div className="invoxa-det-conceptos">
                        <table className="invoxa-det-conceptos-tabla">
                            <thead>
                                <tr>
                                    <th>Cantidad</th>
                                    <th>Descripción</th>
                                    <th className="invoxa-det-col-num">Precio Unitario</th>
                                    <th className="invoxa-det-col-num">Importe</th>
                                </tr>
                            </thead>
                            <tbody>
                                {conceptos.map((c, indice) => (
                                    <tr key={indice}>
                                        <td>{c.cantidad}</td>
                                        <td>{c.descripcion}</td>
                                        <td className="invoxa-det-col-num">{formatearMoneda(c.precio_unitario)}</td>
                                        <td className="invoxa-det-col-num">{formatearMoneda(c.importe)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="invoxa-det-der">
                    <div className="invoxa-det-total">
                        <span className="invoxa-det-total-label">Total a pagar</span>
                        <strong className="invoxa-det-total-monto">{formatearMoneda(detalle.total)}</strong>
                        <div className="invoxa-det-total-desglose">
                            <div className="invoxa-det-total-linea">
                                <span>Subtotal</span>
                                <span>{formatearMoneda(detalle.sub_total)}</span>
                            </div>
                            <div className="invoxa-det-total-linea">
                                <span>Iva</span>
                                <span>{formatearMoneda(detalle.iva)}</span>
                            </div>
                        </div>
                    </div>

                    <div className="invoxa-det-archivos">
                        <span className="invoxa-det-archivos-titulo">ARCHIVOS CARGADOS</span>
                        <div className="invoxa-det-archivos-lista">
                            {detalle.tiene_pdf && (
                                <div className="invoxa-det-archivo invoxa-det-archivo--clicable" onClick={onDescargarPdf}>
                                    <span className="invoxa-det-archivo-icono invoxa-det-archivo-icono--pdf"><IconoDocumento /></span>
                                    <span className="invoxa-det-archivo-nombre">PDF</span>
                                </div>
                            )}
                            {detalle.tiene_xml && (
                                <div className="invoxa-det-archivo invoxa-det-archivo--clicable" onClick={onDescargarXml}>
                                    <span className="invoxa-det-archivo-icono invoxa-det-archivo-icono--xml"><IconoDocumento /></span>
                                    <span className="invoxa-det-archivo-nombre">XML</span>
                                </div>
                            )}
                            {detalle.tiene_comprobante && (
                                <div className="invoxa-det-archivo invoxa-det-archivo--clicable" onClick={onDescargarComprobante}>
                                    <span className="invoxa-det-archivo-icono invoxa-det-archivo-icono--comprobante"><IconoDocumento /></span>
                                    <span className="invoxa-det-archivo-nombre">COMPROBANTE</span>
                                </div>
                            )}
                        </div>
                        {sinArchivos && <span className="invoxa-det-archivos-vacio">Sin archivos cargados</span>}
                    </div>

                    {/* Quién capturó el comprobante y, si el monto no cuadró, por qué. */}
                    {tienePagoInfo && (
                        <div className="invoxa-det-pago-info">
                            <span className="invoxa-det-archivos-titulo">DATOS DEL PAGO</span>
                            <div className="invoxa-det-pago-linea">
                                <span>Registrado por</span>
                                <strong>{detalle.pago_usuario_nombre}</strong>
                            </div>
                            {tieneJustificacion && (
                                <div className="invoxa-det-pago-linea">
                                    <span>Justificación del monto</span>
                                    <p>{detalle.pago_justificacion}</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <div className="invoxa-det-acciones">
                <button type="button" className="invoxa-det-regresar" onClick={onCerrar}>Regresar</button>
            </div>
        </Modal>
    );
}
