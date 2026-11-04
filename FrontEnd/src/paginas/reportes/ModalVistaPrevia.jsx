// Modal de vista previa del contenido de un reporte, sin descargar el .xlsx.
// Portado de la sección "Modal: vista previa" de
// OldFrontEnd/Components/reportes/Methods/reportes.js.
//
// El backend limita a LIMITE_FILAS_VISTA_PREVIA filas (ver
// vista_previa_reporte_svc.py); si `truncado` viene true se avisa que el
// ordenamiento solo aplica a lo mostrado, no al reporte completo.
import { useEffect, useMemo, useState } from 'react';
import { obtener } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import { mostrarCargando, ocultarCargando } from '../../componentes/Cargando.jsx';
import Modal from '../../componentes/Modal.jsx';
import { LIMITE_FILAS_VISTA_PREVIA, compararCeldas, detectarTipoColumna } from './utilidadesReportes.js';

export default function ModalVistaPrevia({ abierto, numReporte, onCerrar }) {
    const [datos, setDatos] = useState(null); // { nombre, encabezados, filas, total_filas, truncado }
    // Reinicio obligatorio en cada apertura (no al cerrar): si no se reinicia,
    // un reporte nuevo hereda el orden del reporte anterior.
    const [columnaOrden, setColumnaOrden] = useState(null);
    const [direccionOrden, setDireccionOrden] = useState(null);

    useEffect(() => {
        if (!abierto || numReporte == null) return;

        let cancelado = false;
        setColumnaOrden(null);
        setDireccionOrden(null);
        setDatos(null);

        (async () => {
            mostrarCargando();
            try {
                const resultado = await obtener(Endpoints.reporteVistaPrevia(numReporte));
                if (!cancelado) setDatos(resultado);
            } catch (error) {
                console.error('Error al cargar la vista previa del reporte:', error);
                if (!cancelado) {
                    mostrarToast('No se pudo cargar la vista previa: ' + error.message, 'error');
                    onCerrar();
                }
            } finally {
                ocultarCargando();
            }
        })();

        return () => { cancelado = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [abierto, numReporte]);

    const filas = datos?.filas || [];
    const encabezados = datos?.encabezados || [];

    // Sin orden activo: se pinta la copia original tal cual llegó del backend
    // (nunca "deshaciendo" un sort, no es reversible). Con orden activo: se
    // ordena una COPIA (no se muta `filas`).
    const filasOrdenadas = useMemo(() => {
        if (columnaOrden === null || !direccionOrden) return filas;
        const tipo = detectarTipoColumna(filas, columnaOrden);
        return [...filas].sort((a, b) => compararCeldas(a[columnaOrden], b[columnaOrden], direccionOrden, tipo));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filas, columnaOrden, direccionOrden]);

    // Ciclo de 3 estados por columna: asc -> desc -> restaurar (sin orden).
    // Click en otra columna reinicia el ciclo (esa arranca en asc).
    function alClicEncabezado(indice) {
        if (columnaOrden !== indice) {
            setColumnaOrden(indice);
            setDireccionOrden('asc');
        } else if (direccionOrden === 'asc') {
            setDireccionOrden('desc');
        } else {
            setColumnaOrden(null);
            setDireccionOrden(null);
        }
    }

    return (
        <Modal
            abierto={abierto}
            onCerrar={onCerrar}
            claseCard="invoxa-reportes-modal invoxa-reportes-vista-previa-card"
        >
            <h2 className="invoxa-form-titulo">{datos?.nombre || 'Vista previa del reporte'}</h2>
            {datos?.truncado && (
                <p className="invoxa-reportes-modal-subtitulo">
                    Mostrando las primeras {LIMITE_FILAS_VISTA_PREVIA} filas de {datos.total_filas}. El
                    ordenamiento aplica solo a las filas mostradas.
                </p>
            )}

            <div className="invoxa-reportes-vista-previa-tabla-wrap">
                <table className="invoxa-reportes-vista-previa-tabla">
                    <thead>
                        <tr>
                            {encabezados.map((texto, indice) => {
                                const activa = columnaOrden === indice && direccionOrden;
                                return (
                                    <th
                                        key={indice}
                                        onClick={() => alClicEncabezado(indice)}
                                        aria-sort={activa ? (direccionOrden === 'asc' ? 'ascending' : 'descending') : 'none'}
                                    >
                                        <span>{texto}</span>
                                        <span className="invoxa-reportes-vp-flecha">
                                            {activa ? (direccionOrden === 'asc' ? '▲' : '▼') : ''}
                                        </span>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {filasOrdenadas.length === 0 ? (
                            <tr>
                                <td colSpan={encabezados.length || 1}>Este reporte no tiene filas.</td>
                            </tr>
                        ) : (
                            filasOrdenadas.map((fila, indiceFila) => (
                                <tr key={indiceFila}>
                                    {fila.map((valorCelda, indiceCelda) => (
                                        <td key={indiceCelda}>{valorCelda ?? ''}</td>
                                    ))}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <div className="invoxa-form-acciones">
                <button type="button" className="invoxa-btn invoxa-btn-secondary" onClick={onCerrar}>
                    Cerrar
                </button>
            </div>
        </Modal>
    );
}
