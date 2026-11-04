// Portado de OldFrontEnd/Components/facturas/{facturas.html,Methods/facturas.js}.
// Es el módulo más pesado del sistema; se dividió en subcomponentes dentro de
// esta misma carpeta (un archivo por modal + la vista de pendientes) para no
// dejar un solo archivo de 1,500 líneas — ver ModalCargarFactura.jsx,
// ModalAgregarFactura.jsx, ModalVerFactura.jsx, ModalComprobante.jsx y
// VistaPendientes.jsx.
//
// Vista de "XML pendientes": el sidemenu ya navega con el query param
// ?vista=pendientes (ver layout/Sidemenu.jsx); el hack de
// sessionStorage.invoxa_facturas_vista_inicial del original ya no existe.
//
// Paginación: el backend pagina por cursor (pagina/tamano_pagina) y aquí se
// van concatenando páginas, igual que el original. El filtro por estado se
// manda al servidor (query param `estado`); búsqueda y filtros avanzados
// siguen trabajando en el cliente sobre lo ya descargado.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { obtener, parchar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { descargarArchivo } from '../../servicios/descargas.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import { mostrarConfirmacion } from '../../componentes/Confirmacion.jsx';
import { formatearFechaTabla } from '../../servicios/fechas.js';
import { useRol } from '../../hooks/useRol.js';
import { solicitarRefrescoNotificaciones, solicitarRefrescoPendientes } from '../../contextos/RefrescoContexto.js';
import ModalCargarFactura from './ModalCargarFactura.jsx';
import ModalAgregarFactura from './ModalAgregarFactura.jsx';
import ModalVerFactura from './ModalVerFactura.jsx';
import ModalComprobante from './ModalComprobante.jsx';
import VistaPendientes from './VistaPendientes.jsx';
import {
    TAMANO_PAGINA,
    CODIGOS_ESTADO,
    BADGE_POR_ESTADO,
    ROLES_AUTORIZAR,
    ROLES_PAGAR,
    ROLES_RECHAZAR,
    ROLES_CARGAR_FACTURA,
    obtenerCodigo,
    obtenerFechaEmision,
    obtenerLimitePago,
    obtenerTotal,
    obtenerEstado,
    obtenerNombreProveedor,
    dentroDeRango,
} from './utilidadesFacturas.js';
import { iconoAutorizar, iconoFiltro, iconoSubirComprobantePago, iconoVerFactura } from '@/assets/iconos/facturas/index.js';
import { iconoAgregar, iconoBusqueda, iconoDescargar } from '@/assets/iconos/comunes/index.js';
import './Facturas.css';

const FILTROS_AVANZADOS_VACIOS = {
    proveedor: '',
    usarEmision: false,
    usarLimite: false,
    fechaDesde: '',
    fechaHasta: '',
    montoMin: null,
    montoMax: null,
};

export default function Facturas() {
    const [searchParams] = useSearchParams();
    const vista = searchParams.get('vista') === 'pendientes' ? 'pendientes' : 'facturas';

    const { tieneRol } = useRol();
    const puedeCargarFactura = tieneRol(ROLES_CARGAR_FACTURA);

    // ---- Listado de facturas ----
    const [facturasCompletas, setFacturasCompletas] = useState([]);
    const [paginaFacturas, setPaginaFacturas] = useState(0);
    const [hayMasFacturas, setHayMasFacturas] = useState(false);
    const [cargandoFacturas, setCargandoFacturas] = useState(false);
    const [estadoActivo, setEstadoActivo] = useState('');
    const [busqueda, setBusqueda] = useState('');

    // ---- Proveedores (select del form manual + filtro avanzado) ----
    const [proveedores, setProveedores] = useState([]);

    // ---- Panel de filtros avanzados ----
    const [panelFiltroAbierto, setPanelFiltroAbierto] = useState(false);
    const [filtrosAvanzados, setFiltrosAvanzados] = useState(FILTROS_AVANZADOS_VACIOS);
    const [formFiltro, setFormFiltro] = useState(FILTROS_AVANZADOS_VACIOS);
    const filtroWrapperRef = useRef(null);

    // ---- XML pendientes ----
    const [pendientes, setPendientes] = useState([]);

    // ---- Modales ----
    const [modalCargarAbierto, setModalCargarAbierto] = useState(false);
    const [modalAgregarAbierto, setModalAgregarAbierto] = useState(false);
    const [modalVerAbierto, setModalVerAbierto] = useState(false);
    const [detalleFactura, setDetalleFactura] = useState(null);
    const [facturaVerActual, setFacturaVerActual] = useState(null);
    const [modalComprobanteAbierto, setModalComprobanteAbierto] = useState(false);
    const [comprobanteContexto, setComprobanteContexto] = useState({ facturaOrigen: null, proveedor: null });

    // ---- Carga de datos ----

    const cargarFacturas = useCallback(async ({ reiniciar = true, señal } = {}) => {
        setCargandoFacturas(true);
        try {
            const paginaBase = reiniciar ? 0 : paginaFacturas;
            const siguiente = paginaBase + 1;
            const codigoEstado = CODIGOS_ESTADO[estadoActivo] || '';
            const parametroEstado = codigoEstado ? `&estado=${codigoEstado}` : '';
            const datos = await obtener(
                `${Endpoints.facturas}?pagina=${siguiente}&tamano_pagina=${TAMANO_PAGINA}${parametroEstado}`,
                { signal: señal },
            );
            const resultados = Array.isArray(datos?.resultados) ? datos.resultados : [];
            setFacturasCompletas((actual) => (reiniciar ? resultados : actual.concat(resultados)));
            setPaginaFacturas(siguiente);
            setHayMasFacturas(Boolean(datos?.hay_mas));
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Error al cargar facturas:', error);
            setHayMasFacturas(false);
        } finally {
            setCargandoFacturas(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [paginaFacturas, estadoActivo]);

    const cargarProveedores = useCallback(async (señal) => {
        try {
            const datos = await obtener(Endpoints.proveedores, { signal: señal });
            setProveedores(Array.isArray(datos) ? datos : []);
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('Error al cargar proveedores:', error);
                setProveedores([]);
            }
        }
    }, []);

    const cargarXmlPendientes = useCallback(async (señal) => {
        try {
            const datos = await obtener(Endpoints.xmlPendientes, { signal: señal });
            setPendientes(Array.isArray(datos) ? datos : []);
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('Error al cargar XML pendientes:', error);
                setPendientes([]);
            }
        }
    }, []);

    // Recarga la página 1 cada vez que cambia el estado elegido en el select
    // (incluida la carga inicial, con estadoActivo === '').
    useEffect(() => {
        const controlador = new AbortController();
        cargarFacturas({ reiniciar: true, señal: controlador.signal });
        return () => controlador.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [estadoActivo]);

    useEffect(() => {
        const controlador = new AbortController();
        cargarProveedores(controlador.signal);
        cargarXmlPendientes(controlador.signal);
        return () => controlador.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Al entrar a la vista de pendientes (navegación desde el sidemenu) se
    // refresca con datos más recientes, igual que toggleVistaPendientesXml()
    // en el original.
    useEffect(() => {
        if (vista !== 'pendientes') return;
        const controlador = new AbortController();
        cargarXmlPendientes(controlador.signal);
        return () => controlador.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [vista]);

    // Cierra el panel de filtros al hacer clic fuera de él.
    useEffect(() => {
        function alHacerClicFuera(e) {
            if (filtroWrapperRef.current && !filtroWrapperRef.current.contains(e.target)) {
                setPanelFiltroAbierto(false);
            }
        }
        document.addEventListener('click', alHacerClicFuera);
        return () => document.removeEventListener('click', alHacerClicFuera);
    }, []);

    // ---- Búsqueda + filtros avanzados (cliente) ----

    const facturasFiltradas = useMemo(() => {
        const texto = busqueda.trim().toLowerCase();

        return facturasCompletas.filter((factura) => {
            const coincideTexto =
                String(obtenerCodigo(factura)).toLowerCase().includes(texto) ||
                obtenerNombreProveedor(factura).toLowerCase().includes(texto);

            const coincideProveedor = filtrosAvanzados.proveedor === '' ||
                obtenerNombreProveedor(factura) === filtrosAvanzados.proveedor;

            const coincideFecha = coincideRangoFecha(factura, filtrosAvanzados);

            const total = Number(obtenerTotal(factura)) || 0;
            const coincideMontoMin = filtrosAvanzados.montoMin === null || total >= filtrosAvanzados.montoMin;
            const coincideMontoMax = filtrosAvanzados.montoMax === null || total <= filtrosAvanzados.montoMax;

            return coincideTexto && coincideProveedor && coincideFecha && coincideMontoMin && coincideMontoMax;
        });
    }, [facturasCompletas, busqueda, filtrosAvanzados]);

    function coincideRangoFecha(factura, filtros) {
        const { usarEmision, usarLimite, fechaDesde, fechaHasta } = filtros;
        if (!usarEmision && !usarLimite) return true;
        if (!fechaDesde && !fechaHasta) return true;

        const fechas = [];
        if (usarEmision) fechas.push(formatearFechaTabla(obtenerFechaEmision(factura)));
        if (usarLimite) fechas.push(formatearFechaTabla(obtenerLimitePago(factura)));

        return fechas.some((fecha) => dentroDeRango(fecha, fechaDesde, fechaHasta));
    }

    function aplicarFiltrosAvanzados() {
        setFiltrosAvanzados(formFiltro);
        setPanelFiltroAbierto(false);
    }

    function limpiarFiltrosAvanzados() {
        setFormFiltro(FILTROS_AVANZADOS_VACIOS);
        setFiltrosAvanzados(FILTROS_AVANZADOS_VACIOS);
    }

    // ---- Acciones sobre una factura ----

    async function autorizarFactura(codigo) {
        try {
            await parchar(Endpoints.facturasAutorizar, { num: codigo });
            // No se manda num_usuario: el backend lo toma siempre de la sesión (H3).
            cargarFacturas({ reiniciar: true });
            // El backend deja una notificación AUT: refresco inmediato de la
            // campana, sin esperar los 45s del sondeo (ver RefrescoContexto.js).
            solicitarRefrescoNotificaciones();
        } catch (error) {
            console.error('Error al autorizar factura:', error);
            mostrarToast('No se pudo autorizar la factura: ' + error.message, 'error');
        }
    }

    // A diferencia de autorizar, rechazar sí pide confirmación: es la única
    // acción del listado que deja la factura en un estado del que no se regresa.
    async function rechazarFactura(codigo) {
        const confirmado = await mostrarConfirmacion(
            'Esta acción no se puede deshacer. ¿Rechazar esta factura?',
            { titulo: 'Rechazar factura' },
        );
        if (!confirmado) return;

        try {
            await parchar(Endpoints.facturasRechazar, { num: codigo });
            cargarFacturas({ reiniciar: true });
            // El backend deja una notificación REA: mismo refresco inmediato.
            solicitarRefrescoNotificaciones();
        } catch (error) {
            console.error('Error al rechazar factura:', error);
            mostrarToast('No se pudo rechazar la factura: ' + error.message, 'error');
        }
    }

    // El backend deja una notificación DESCARGA por cada archivo servido.
    // descargarArchivo() no distingue éxito de error (avisa por toast y no
    // devuelve nada), así que el refresco va incondicional: si la descarga
    // falló no había notificación nueva y solo se gasta una consulta de más.
    async function descargarXml(numFactura) {
        await descargarArchivo(Endpoints.facturaDescargarXml(numFactura), `factura_${numFactura}.xml`, 'Esta factura no tiene XML disponible.');
        solicitarRefrescoNotificaciones();
    }

    async function descargarPdf(numFactura) {
        await descargarArchivo(Endpoints.facturaDescargarPdf(numFactura), `factura_${numFactura}.pdf`, 'Esta factura no tiene PDF disponible.');
        solicitarRefrescoNotificaciones();
    }

    async function descargarComprobante(numFactura) {
        await descargarArchivo(Endpoints.facturaDescargarComprobante(numFactura), `comprobante_${numFactura}`, 'Esta factura no tiene comprobante disponible.');
        solicitarRefrescoNotificaciones();
    }

    // Botón "descargar" de la fila: descarga todo lo que la factura tenga
    // cargado (XML y/o PDF), consultando primero el detalle para no lanzar
    // descargas de archivos inexistentes.
    async function descargarArchivosFactura(codigo) {
        let detalle;
        try {
            detalle = await obtener(Endpoints.facturaDetalle(codigo));
        } catch (error) {
            console.error('Error al consultar los archivos de la factura:', error);
            mostrarToast('No se pudo consultar los archivos de la factura: ' + error.message, 'error');
            return;
        }

        if (!detalle.tiene_xml && !detalle.tiene_pdf) {
            mostrarToast('Esta factura no tiene XML ni PDF disponibles para descargar.', 'error');
            return;
        }

        if (detalle.tiene_xml) await descargarXml(codigo);
        if (detalle.tiene_pdf) await descargarPdf(codigo);
    }

    async function abrirModalVerFactura(codigo) {
        try {
            const detalle = await obtener(Endpoints.facturaDetalle(codigo));
            setDetalleFactura(detalle);
            setFacturaVerActual(codigo);
            setModalVerAbierto(true);
        } catch (error) {
            console.error('Error al cargar el detalle de la factura:', error);
            mostrarToast('No se pudo cargar el detalle de la factura: ' + error.message, 'error');
        }
    }

    function abrirModalComprobante(factura) {
        setComprobanteContexto({
            facturaOrigen: obtenerCodigo(factura),
            proveedor: obtenerNombreProveedor(factura),
        });
        setModalComprobanteAbierto(true);
    }

    async function descargarXmlPendiente(num) {
        await descargarArchivo(Endpoints.xmlPendienteDescargar(num), `pendiente_${num}.xml`, 'No se pudo descargar el XML.');
        solicitarRefrescoNotificaciones();
    }

    async function descartarXmlPendiente(num) {
        const confirmado = await mostrarConfirmacion(
            'Esta acción no se puede deshacer. ¿Descartar esta factura pendiente de revisión?',
            { titulo: 'Descartar factura pendiente' },
        );
        if (!confirmado) return;

        try {
            await parchar(Endpoints.xmlPendienteDescartar(num));
            mostrarToast('Factura pendiente descartada.', 'exito');
            cargarXmlPendientes();
            // Descartar cambia el conteo de "XML pendientes": refresca el
            // badge del sidemenu sin esperar a que el usuario renavegue.
            solicitarRefrescoPendientes();
        } catch (error) {
            console.error('Error al descartar XML pendiente:', error);
            mostrarToast('No se pudo descartar el pendiente: ' + error.message, 'error');
        }
    }

    return (
        <>
            <div className="invoxa-card invoxa-facturas-toolbar">
                <div className="invoxa-filtro-wrapper" ref={filtroWrapperRef}>
                    <button
                        className="invoxa-btn-filtro"
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setPanelFiltroAbierto((v) => !v); }}
                    >
                        <img src={iconoFiltro} alt="Filtro" />
                    </button>

                    <div className={`invoxa-filtro-panel${panelFiltroAbierto ? ' invoxa-filtro-abierto' : ''}`}>
                        <div className="invoxa-filtro-seccion">
                            <label className="invoxa-filtro-label">Filtrar por proveedor</label>
                            <select
                                className="invoxa-filtro-select"
                                value={formFiltro.proveedor}
                                onChange={(e) => setFormFiltro((f) => ({ ...f, proveedor: e.target.value }))}
                            >
                                <option value="">Selecciona un proveedor</option>
                                {proveedores.map((p) => (
                                    <option key={p.numero_proveedor} value={p.nombre_proveedor}>{p.nombre_proveedor}</option>
                                ))}
                            </select>
                        </div>

                        <div className="invoxa-filtro-seccion">
                            <label className="invoxa-filtro-label">Filtrar por fecha</label>
                            <div className="invoxa-filtro-checks">
                                <label className="invoxa-filtro-check">
                                    <input
                                        type="checkbox"
                                        checked={formFiltro.usarEmision}
                                        onChange={(e) => setFormFiltro((f) => ({ ...f, usarEmision: e.target.checked }))}
                                    />
                                    <span>Fecha de emisión</span>
                                </label>
                                <label className="invoxa-filtro-check">
                                    <input
                                        type="checkbox"
                                        checked={formFiltro.usarLimite}
                                        onChange={(e) => setFormFiltro((f) => ({ ...f, usarLimite: e.target.checked }))}
                                    />
                                    <span>Límite de pago</span>
                                </label>
                            </div>
                            <div className="invoxa-filtro-caja">
                                <div className="invoxa-filtro-rango">
                                    <div className="invoxa-filtro-campo">
                                        <label>Desde</label>
                                        <input
                                            type="date"
                                            value={formFiltro.fechaDesde}
                                            onChange={(e) => setFormFiltro((f) => ({ ...f, fechaDesde: e.target.value }))}
                                        />
                                    </div>
                                    <div className="invoxa-filtro-campo">
                                        <label>Hasta</label>
                                        <input
                                            type="date"
                                            value={formFiltro.fechaHasta}
                                            onChange={(e) => setFormFiltro((f) => ({ ...f, fechaHasta: e.target.value }))}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="invoxa-filtro-seccion">
                            <label className="invoxa-filtro-label">Filtrar por monto</label>
                            <div className="invoxa-filtro-rango">
                                <div className="invoxa-filtro-campo">
                                    <label>Mínimo</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        placeholder="Ej. 1000.00"
                                        value={formFiltro.montoMin ?? ''}
                                        onChange={(e) => setFormFiltro((f) => ({
                                            ...f, montoMin: e.target.value === '' ? null : parseFloat(e.target.value),
                                        }))}
                                    />
                                </div>
                                <div className="invoxa-filtro-campo">
                                    <label>Máximo</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        placeholder="Ej. 5000.00"
                                        value={formFiltro.montoMax ?? ''}
                                        onChange={(e) => setFormFiltro((f) => ({
                                            ...f, montoMax: e.target.value === '' ? null : parseFloat(e.target.value),
                                        }))}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="invoxa-filtro-acciones">
                            <button type="button" className="invoxa-filtro-limpiar" onClick={limpiarFiltrosAvanzados}>Limpiar</button>
                            <button type="button" className="invoxa-filtro-aplicar" onClick={aplicarFiltrosAvanzados}>Aplicar</button>
                        </div>
                    </div>
                </div>

                <div className="invoxa-caja-busqueda">
                    <img src={iconoBusqueda} alt="Buscar" />
                    <input
                        type="text"
                        placeholder="Buscar por proveedor o factura"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                    />
                </div>

                <select
                    className="invoxa-select-estados"
                    value={estadoActivo}
                    onChange={(e) => setEstadoActivo(e.target.value)}
                >
                    <option value="">Todos los estados</option>
                    <option value="Recibida">Recibida</option>
                    <option value="Autorizada">Autorizada</option>
                    <option value="Pagada">Pagada</option>
                </select>

                {puedeCargarFactura && (
                    <button className="invoxa-btn invoxa-btn-agregar" type="button" onClick={() => setModalCargarAbierto(true)}>
                        <img src={iconoAgregar} alt="Agregar" />
                        Agregar
                    </button>
                )}
            </div>

            {vista === 'facturas' ? (
                <div className="invoxa-card invoxa-facturas-fondo">
                    <div className="invoxa-tabla-silueta invoxa-facturas-tabla-silueta">
                        <table className="invoxa-tabla">
                            <thead>
                                <tr>
                                    <th>Factura</th>
                                    <th>Proveedor</th>
                                    <th>Fecha de emisión</th>
                                    <th>Monto a pagar</th>
                                    <th>Limite de pago</th>
                                    <th>Estado</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {facturasFiltradas.length === 0 ? (
                                    <tr className="invoxa-tabla-vacio">
                                        <td colSpan={7}>
                                            {cargandoFacturas ? 'Cargando facturas…' : 'No se encontraron facturas.'}
                                        </td>
                                    </tr>
                                ) : (
                                    facturasFiltradas.map((factura) => {
                                        const codigo = obtenerCodigo(factura);
                                        const estado = obtenerEstado(factura);
                                        const clase = BADGE_POR_ESTADO[estado] || '';

                                        return (
                                            <tr key={codigo}>
                                                <td>{codigo}</td>
                                                <td>{obtenerNombreProveedor(factura)}</td>
                                                <td>{formatearFechaTabla(obtenerFechaEmision(factura))}</td>
                                                <td>${Number(obtenerTotal(factura)).toFixed(2)}</td>
                                                <td>{formatearFechaTabla(obtenerLimitePago(factura))}</td>
                                                <td><span className={`invoxa-badge-estado ${clase}`}>{estado}</span></td>
                                                <td>
                                                    <div className="invoxa-acciones-celda">
                                                        {estado === 'Recibida' && tieneRol(ROLES_AUTORIZAR) && (
                                                            <button className="invoxa-btn-accion" type="button" onClick={() => autorizarFactura(codigo)}>
                                                                <img src={iconoAutorizar} alt="autorizar" />
                                                            </button>
                                                        )}
                                                        {estado === 'Autorizada' && tieneRol(ROLES_PAGAR) && (
                                                            <button className="invoxa-btn-accion" type="button" onClick={() => abrirModalComprobante(factura)}>
                                                                <img src={iconoSubirComprobantePago} alt="subir comprobante" />
                                                            </button>
                                                        )}
                                                        {estado === 'Recibida' && tieneRol(ROLES_RECHAZAR) && (
                                                            <button
                                                                className="invoxa-btn-accion invoxa-btn-rechazar"
                                                                type="button"
                                                                aria-label="Rechazar"
                                                                onClick={() => rechazarFactura(codigo)}
                                                            >
                                                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                                    <line x1="6" y1="6" x2="18" y2="18" />
                                                                    <line x1="18" y1="6" x2="6" y2="18" />
                                                                </svg>
                                                            </button>
                                                        )}
                                                        <button className="invoxa-btn-accion" type="button" onClick={() => abrirModalVerFactura(codigo)}>
                                                            <img src={iconoVerFactura} alt="ver" />
                                                        </button>
                                                        <button className="invoxa-btn-accion" type="button" onClick={() => descargarArchivosFactura(codigo)}>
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

                        {hayMasFacturas && (
                            <div className="invoxa-cargar-mas">
                                <button
                                    className="invoxa-btn invoxa-btn-secondary"
                                    type="button"
                                    disabled={cargandoFacturas}
                                    onClick={() => cargarFacturas({ reiniciar: false })}
                                >
                                    {cargandoFacturas ? 'Cargando…' : 'Cargar más facturas'}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <VistaPendientes
                    pendientes={pendientes}
                    onDescargar={descargarXmlPendiente}
                    onDescartar={descartarXmlPendiente}
                />
            )}

            <ModalCargarFactura
                abierto={modalCargarAbierto}
                onCerrar={() => setModalCargarAbierto(false)}
                onAbrirFormManual={() => setModalAgregarAbierto(true)}
                onExito={() => cargarFacturas({ reiniciar: true })}
            />

            <ModalAgregarFactura
                abierto={modalAgregarAbierto}
                onCerrar={() => setModalAgregarAbierto(false)}
                proveedores={proveedores}
                onExito={() => cargarFacturas({ reiniciar: true })}
            />

            <ModalVerFactura
                abierto={modalVerAbierto}
                detalle={detalleFactura}
                onCerrar={() => setModalVerAbierto(false)}
                onDescargarPdf={() => facturaVerActual && descargarPdf(facturaVerActual)}
                onDescargarXml={() => facturaVerActual && descargarXml(facturaVerActual)}
                onDescargarComprobante={() => facturaVerActual && descargarComprobante(facturaVerActual)}
            />

            <ModalComprobante
                abierto={modalComprobanteAbierto}
                facturaOrigen={comprobanteContexto.facturaOrigen}
                proveedorNombre={comprobanteContexto.proveedor}
                facturasCompletas={facturasCompletas}
                onCerrar={() => setModalComprobanteAbierto(false)}
                onExito={() => cargarFacturas({ reiniciar: true })}
            />
        </>
    );
}
