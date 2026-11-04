// Portado de OldFrontEnd/Components/reportes/{reportes.html,Methods/reportes.js}.
// Dividido en subcomponentes dentro de esta carpeta (mismo criterio que
// paginas/facturas/): orquestador aquí + ModalGeneracion.jsx (reutilizado
// para los dos niveles, sistema y personal) + ModalVistaPrevia.jsx +
// utilidadesReportes.js.
//
// Los cuatro flujos de generación/programación tienen endpoint propio a
// propósito (poder divergir después sin condicionales), ver
// Backend/2-estructura-backend.md sección "Reportes". El engrane de
// configuración (nivel sistema) solo es visible para ADM/GDA — con
// useRol()/render condicional, no [hidden].
import { useCallback, useEffect, useState } from 'react';
import { obtener } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { descargarArchivo } from '../../servicios/descargas.js';
import { formatearFechaHora } from '../../servicios/fechas.js';
import { useRol } from '../../hooks/useRol.js';
import { solicitarRefrescoNotificaciones } from '../../contextos/RefrescoContexto.js';
import ModalGeneracion from './ModalGeneracion.jsx';
import ModalVistaPrevia from './ModalVistaPrevia.jsx';
import {
    ROLES_CONFIG_SISTEMA,
    obtenerNumeroReporte,
    obtenerNombreReporte,
    obtenerProveedoresReporte,
    obtenerFechaReporte,
    obtenerMontoTotalReporte,
    obtenerFacturasReporte,
    formatearMoneda,
} from './utilidadesReportes.js';
import {
    iconoAgregar,
    iconoConfiguracion,
    iconoDescargar,
    iconoDineroInvertido,
    iconoTotalFacturas,
    iconoTotalProveedores,
    iconoTotalReportes,
} from '@/assets/iconos/reportes/index.js';
import { iconoVerFactura } from '@/assets/iconos/facturas/index.js';
import './Reportes.css';

export default function Reportes() {
    const { tieneRol } = useRol();
    const puedeConfigurarSistema = tieneRol(ROLES_CONFIG_SISTEMA);

    const [kpis, setKpis] = useState(null);
    const [reportes, setReportes] = useState([]);
    const [proveedores, setProveedores] = useState([]);
    const [cargandoReportes, setCargandoReportes] = useState(false);

    const [modalConfigAbierto, setModalConfigAbierto] = useState(false);
    const [modalGenerarAbierto, setModalGenerarAbierto] = useState(false);
    const [vistaPreviaAbierta, setVistaPreviaAbierta] = useState(false);
    const [vistaPreviaNum, setVistaPreviaNum] = useState(null);

    const cargarKpis = useCallback(async () => {
        try {
            const datos = await obtener(Endpoints.kpiReportes);
            setKpis(Array.isArray(datos) ? datos[0] : datos);
        } catch (error) {
            console.error('Error al cargar KPIs de reportes:', error);
            setKpis(null);
        }
    }, []);

    const cargarReportes = useCallback(async () => {
        setCargandoReportes(true);
        try {
            const datos = await obtener(Endpoints.reportes);
            setReportes(Array.isArray(datos) ? datos : []);
        } catch (error) {
            console.error('Error al cargar reportes:', error);
            setReportes([]);
        } finally {
            setCargandoReportes(false);
        }
    }, []);

    const cargarProveedores = useCallback(async () => {
        try {
            const datos = await obtener(Endpoints.proveedores);
            setProveedores(Array.isArray(datos) ? datos : []);
        } catch (error) {
            console.error('Error al cargar proveedores:', error);
            setProveedores([]);
        }
    }, []);

    useEffect(() => {
        cargarKpis();
        cargarReportes();
        cargarProveedores();
    }, [cargarKpis, cargarReportes, cargarProveedores]);

    // Se pasa a ambos ModalGeneracion: solo se llama cuando de verdad se generó
    // un reporte nuevo (no al guardar una programación sin generación
    // inmediata), igual que cargarKpis()/cargarReportes()/refrescarNotificaciones()
    // en el original.
    async function alGenerarReporte() {
        await Promise.all([cargarKpis(), cargarReportes()]);
        solicitarRefrescoNotificaciones();
    }

    // El backend deja una notificación DESCARGA; descargarArchivo() no
    // distingue éxito de error, así que el refresco va incondicional (una
    // descarga fallida solo cuesta una consulta de más).
    async function descargarReporte(num) {
        await descargarArchivo(Endpoints.reporteDescargar(num), `reporte_${num}.xlsx`, 'Este reporte no tiene archivo disponible.');
        solicitarRefrescoNotificaciones();
    }

    function abrirVistaPrevia(num) {
        setVistaPreviaNum(num);
        setVistaPreviaAbierta(true);
    }

    const kpisSeguro = kpis || {};

    return (
        <>
            <div className="invoxa-card invoxa-reportes-toolbar">
                {puedeConfigurarSistema && (
                    <button
                        className="invoxa-btn-filtro"
                        type="button"
                        title="Configuración"
                        aria-label="Configuración"
                        onClick={() => setModalConfigAbierto(true)}
                    >
                        <img src={iconoConfiguracion} alt="Configuración" />
                    </button>
                )}

                <button
                    className="invoxa-btn invoxa-btn-agregar invoxa-btn-pill"
                    type="button"
                    onClick={() => setModalGenerarAbierto(true)}
                >
                    <img src={iconoAgregar} alt="Generar" />
                    Generar
                </button>
            </div>

            <div className="invoxa-card invoxa-reportes-contenido">
                <div className="invoxa-kpi-fila invoxa-reportes-kpis">
                    <div className="invoxa-kpi-card invoxa-kpi-cafe">
                        <div className="invoxa-kpi-top">
                            <span className="invoxa-kpi-title">Total de reportes</span>
                            <span className="invoxa-kpi-icon"><img src={iconoTotalReportes} alt="Total de reportes" /></span>
                        </div>
                        <p className="invoxa-kpi-value">{kpisSeguro.total_reportes ?? '--'}</p>
                    </div>

                    <div className="invoxa-kpi-card invoxa-kpi-azul">
                        <div className="invoxa-kpi-top">
                            <span className="invoxa-kpi-title">Total de facturas</span>
                            <span className="invoxa-kpi-icon"><img src={iconoTotalFacturas} alt="Total de facturas" /></span>
                        </div>
                        <p className="invoxa-kpi-value">{kpisSeguro.total_facturas ?? '--'}</p>
                    </div>

                    <div className="invoxa-kpi-card invoxa-kpi-gris">
                        <div className="invoxa-kpi-top">
                            <span className="invoxa-kpi-title">Total de proveedores</span>
                            <span className="invoxa-kpi-icon"><img src={iconoTotalProveedores} alt="Total de proveedores" /></span>
                        </div>
                        <p className="invoxa-kpi-value">{kpisSeguro.total_proveedores ?? '--'}</p>
                    </div>

                    <div className="invoxa-kpi-card invoxa-kpi-morado">
                        <div className="invoxa-kpi-top">
                            <span className="invoxa-kpi-title">Dinero invertido</span>
                            <span className="invoxa-kpi-icon"><img src={iconoDineroInvertido} alt="Dinero invertido" /></span>
                        </div>
                        <p className="invoxa-kpi-value">{kpis ? formatearMoneda(kpisSeguro.dinero_invertido) : '--'}</p>
                    </div>
                </div>

                <div className="invoxa-tabla-silueta invoxa-reportes-tabla-silueta">
                    <table className="invoxa-tabla">
                        <thead>
                            <tr>
                                <th>Nombre de reporte</th>
                                <th>Proveedores</th>
                                <th>Fecha de generación</th>
                                <th>Monto total</th>
                                <th>Facturas</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {reportes.length === 0 ? (
                                <tr className="invoxa-tabla-vacio">
                                    <td colSpan={6}>
                                        {cargandoReportes ? 'Cargando reportes…' : 'No se encontraron reportes.'}
                                    </td>
                                </tr>
                            ) : (
                                reportes.map((reporte) => {
                                    const numero = obtenerNumeroReporte(reporte);
                                    return (
                                        <tr key={numero}>
                                            <td>{obtenerNombreReporte(reporte)}</td>
                                            <td>{obtenerProveedoresReporte(reporte)}</td>
                                            <td>{formatearFechaHora(obtenerFechaReporte(reporte))}</td>
                                            <td>{formatearMoneda(obtenerMontoTotalReporte(reporte))}</td>
                                            <td>{obtenerFacturasReporte(reporte)}</td>
                                            <td>
                                                <div className="invoxa-acciones-celda">
                                                    <button
                                                        className="invoxa-btn-accion"
                                                        type="button"
                                                        onClick={() => abrirVistaPrevia(numero)}
                                                    >
                                                        <img src={iconoVerFactura} alt="vista previa" />
                                                    </button>
                                                    <button
                                                        className="invoxa-btn-accion"
                                                        type="button"
                                                        onClick={() => descargarReporte(numero)}
                                                    >
                                                        <img src={iconoDescargar} alt="descargar" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <ModalGeneracion
                abierto={modalConfigAbierto}
                onCerrar={() => setModalConfigAbierto(false)}
                nivel="sistema"
                titulo="Generación de reporte"
                subtitulo="Aplica a nivel sistema, para todos los usuarios."
                endpointGenerar={Endpoints.reportesGenerarSistema}
                endpointProgramar={Endpoints.reportesProgramarSistema}
                proveedores={proveedores}
                permitirGenerarAhora={false}
                onExito={alGenerarReporte}
            />

            <ModalGeneracion
                abierto={modalGenerarAbierto}
                onCerrar={() => setModalGenerarAbierto(false)}
                nivel="personal"
                titulo="Generar reporte"
                subtitulo="Aplica solo a tu usuario."
                endpointGenerar={Endpoints.reportesGenerarPersonal}
                endpointProgramar={Endpoints.reportesProgramarPersonal}
                proveedores={proveedores}
                permitirGenerarAhora
                onExito={alGenerarReporte}
            />

            <ModalVistaPrevia
                abierto={vistaPreviaAbierta}
                numReporte={vistaPreviaNum}
                onCerrar={() => setVistaPreviaAbierta(false)}
            />
        </>
    );
}
