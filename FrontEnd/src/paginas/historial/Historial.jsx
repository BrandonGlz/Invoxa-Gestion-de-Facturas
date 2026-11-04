// Portado de OldFrontEnd/Components/historial/{historial.html,Methods/historial.js}.
// Conserva: KPIs por tipo de movimiento, paginación por cursor (fecha del
// último movimiento cargado, concatenando páginas con "Cargar más"), filtro
// en cliente (tipo + rango de fecha de emisión) sobre lo ya descargado, y los
// íconos SVG en línea por tipo (todavía no hay assets .png para este módulo,
// igual que el original). El tipo MOD no tenía color de ícono propio en el
// CSS original (solo REC/AUT/REA/PAG); se preserva esa laguna, no se le
// inventa un color nuevo.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { obtener } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { formatearFechaHora } from '../../servicios/fechas.js';
import { iconoFiltro } from '@/assets/iconos/facturas/index.js';
import './Historial.css';

const TIPOS = [
    { valor: '', etiqueta: 'Selecciona un estado' },
    { valor: 'REC', etiqueta: 'Registrado' },
    { valor: 'AUT', etiqueta: 'Autorizado' },
    { valor: 'REA', etiqueta: 'Rechazada' },
    { valor: 'PAG', etiqueta: 'Pagado' },
    { valor: 'MOD', etiqueta: 'Modificada' },
];

function IconoTipo({ tipo }) {
    switch (tipo) {
        case 'REC':
            return (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="5" width="18" height="14" rx="2"></rect>
                    <path d="M3 7l9 6 9-6"></path>
                </svg>
            );
        case 'AUT':
            return (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9"></circle>
                    <path d="M8 12.5l2.5 2.5L16 9.5"></path>
                </svg>
            );
        case 'REA':
            return (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9"></circle>
                    <path d="M9 9l6 6M15 9l-6 6"></path>
                </svg>
            );
        case 'PAG':
            return (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9"></circle>
                    <path d="M12 7v7M9 11l3 3 3-3"></path>
                </svg>
            );
        case 'MOD':
            return (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 20h9"></path>
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
                </svg>
            );
        default:
            return null;
    }
}

function IconoPersona() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="3.5"></circle>
            <path d="M5 20c1.5-4 5-5.5 7-5.5s5.5 1.5 7 5.5"></path>
        </svg>
    );
}

function IconoReloj() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9"></circle>
            <path d="M12 7v5l3.5 2"></path>
        </svg>
    );
}

// Revisa si un movimiento entra en el rango de fechas del panel, comparando
// solo la parte de fecha (YYYY-MM-DD) de su timestamp.
function coincideRangoFecha(item, filtros) {
    const { usarFecha, fechaDesde, fechaHasta } = filtros;
    if (!usarFecha) return true;
    if (!fechaDesde && !fechaHasta) return true;
    if (!item.fecha) return false;

    const fecha = String(item.fecha).split('T')[0];
    if (fechaDesde && fecha < fechaDesde) return false;
    if (fechaHasta && fecha > fechaHasta) return false;
    return true;
}

const FILTROS_VACIOS = { tipo: '', usarFecha: false, fechaDesde: '', fechaHasta: '' };

export default function Historial() {
    const [kpis, setKpis] = useState({ registrado: 0, autorizado: 0, rechazado: 0, pagado: 0 });
    const [historial, setHistorial] = useState([]);
    const [cursor, setCursor] = useState(null);
    const [hayMas, setHayMas] = useState(false);
    const [cargando, setCargando] = useState(false);

    const [panelAbierto, setPanelAbierto] = useState(false);
    const [filtros, setFiltros] = useState(FILTROS_VACIOS);
    const [borrador, setBorrador] = useState(FILTROS_VACIOS);

    const wrapperRef = useRef(null);

    const cargarPagina = useCallback(async (cursorActual, señal) => {
        setCargando(true);
        try {
            const ruta = cursorActual
                ? `${Endpoints.historialTabla}?fecha_cursor=${encodeURIComponent(cursorActual)}`
                : Endpoints.historialTabla;
            const datos = await obtener(ruta, { signal: señal });
            const resultados = Array.isArray(datos?.resultados) ? datos.resultados : [];

            setHistorial((actual) => (cursorActual ? actual.concat(resultados) : resultados));
            const nuevoCursor = datos?.fecha_cursor || null;
            setCursor(nuevoCursor);
            // Sin cursor de vuelta no hay por dónde seguir, aunque el backend
            // diga que quedan más.
            setHayMas(Boolean(datos?.hay_mas) && Boolean(nuevoCursor));
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Error al cargar la actividad reciente:', error);
            setHayMas(false);
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        const controlador = new AbortController();

        (async () => {
            try {
                const data = await obtener(Endpoints.kpiHistorial, { signal: controlador.signal });
                const info = Array.isArray(data) ? data[0] : data;
                if (info) {
                    setKpis({
                        registrado: info.registrado ?? 0,
                        autorizado: info.autorizado ?? 0,
                        rechazado: info.rechazado ?? 0,
                        pagado: info.pagado ?? 0,
                    });
                }
            } catch (error) {
                if (error.name !== 'AbortError') console.error('Error al cargar KPIs de historial:', error);
            }
        })();

        cargarPagina(null, controlador.signal);

        return () => controlador.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Cierra el panel de filtro al hacer clic fuera de él.
    useEffect(() => {
        function alHacerClicFuera(e) {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setPanelAbierto(false);
        }
        document.addEventListener('click', alHacerClicFuera);
        return () => document.removeEventListener('click', alHacerClicFuera);
    }, []);

    const listaFiltrada = useMemo(
        () => historial.filter((item) => {
            const coincideTipo = filtros.tipo === '' || item.tipo === filtros.tipo;
            return coincideTipo && coincideRangoFecha(item, filtros);
        }),
        [historial, filtros],
    );

    function aplicarFiltrosPanel() {
        setFiltros(borrador);
        setPanelAbierto(false);
    }

    function limpiarFiltrosPanel() {
        setBorrador(FILTROS_VACIOS);
        setFiltros(FILTROS_VACIOS);
    }

    return (
        <div className="invoxa-card invoxa-historial-contenido">
            <div className="invoxa-filtro-wrapper invoxa-historial-filtro-fila" ref={wrapperRef}>
                <button
                    className="invoxa-btn-filtro"
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setPanelAbierto((v) => !v); }}
                >
                    <img src={iconoFiltro} alt="Filtro" />
                </button>

                <div className={`invoxa-filtro-panel${panelAbierto ? ' invoxa-filtro-abierto' : ''}`}>
                    <div className="invoxa-filtro-seccion">
                        <label className="invoxa-filtro-label">Filtrar por estado</label>
                        <select
                            className="invoxa-filtro-select"
                            value={borrador.tipo}
                            onChange={(e) => setBorrador((b) => ({ ...b, tipo: e.target.value }))}
                        >
                            {TIPOS.map((t) => (
                                <option key={t.valor} value={t.valor}>{t.etiqueta}</option>
                            ))}
                        </select>
                    </div>

                    <div className="invoxa-filtro-seccion">
                        <label className="invoxa-filtro-label">Filtrar por fecha</label>
                        <div className="invoxa-filtro-checks">
                            <label className="invoxa-filtro-check">
                                <input
                                    type="checkbox"
                                    checked={borrador.usarFecha}
                                    onChange={(e) => setBorrador((b) => ({ ...b, usarFecha: e.target.checked }))}
                                />
                                <span>Fecha de emisión</span>
                            </label>
                        </div>
                        <div className="invoxa-filtro-caja">
                            <div className="invoxa-filtro-rango">
                                <div className="invoxa-filtro-campo">
                                    <label>Desde</label>
                                    <input
                                        type="date"
                                        value={borrador.fechaDesde}
                                        onChange={(e) => setBorrador((b) => ({ ...b, fechaDesde: e.target.value }))}
                                    />
                                </div>
                                <div className="invoxa-filtro-campo">
                                    <label>Hasta</label>
                                    <input
                                        type="date"
                                        value={borrador.fechaHasta}
                                        onChange={(e) => setBorrador((b) => ({ ...b, fechaHasta: e.target.value }))}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="invoxa-filtro-acciones">
                        <button type="button" className="invoxa-filtro-limpiar" onClick={limpiarFiltrosPanel}>
                            Limpiar
                        </button>
                        <button type="button" className="invoxa-filtro-aplicar" onClick={aplicarFiltrosPanel}>
                            Aplicar
                        </button>
                    </div>
                </div>
            </div>

            <div className="invoxa-kpi-fila invoxa-historial-kpis">
                <div className="invoxa-kpi-card invoxa-kpi-amarillo">
                    <div className="invoxa-kpi-top">
                        <span className="invoxa-kpi-title">Registrado</span>
                        <span className="invoxa-kpi-icon"><IconoTipo tipo="REC" /></span>
                    </div>
                    <p className="invoxa-kpi-value">{kpis.registrado}</p>
                </div>

                <div className="invoxa-kpi-card invoxa-kpi-verde">
                    <div className="invoxa-kpi-top">
                        <span className="invoxa-kpi-title">Autorizado</span>
                        <span className="invoxa-kpi-icon"><IconoTipo tipo="AUT" /></span>
                    </div>
                    <p className="invoxa-kpi-value">{kpis.autorizado}</p>
                </div>

                <div className="invoxa-kpi-card invoxa-kpi-rojo">
                    <div className="invoxa-kpi-top">
                        <span className="invoxa-kpi-title">Rechazada</span>
                        <span className="invoxa-kpi-icon"><IconoTipo tipo="REA" /></span>
                    </div>
                    <p className="invoxa-kpi-value">{kpis.rechazado}</p>
                </div>

                <div className="invoxa-kpi-card invoxa-kpi-morado">
                    <div className="invoxa-kpi-top">
                        <span className="invoxa-kpi-title">Pagado</span>
                        <span className="invoxa-kpi-icon"><IconoTipo tipo="PAG" /></span>
                    </div>
                    <p className="invoxa-kpi-value">{kpis.pagado}</p>
                </div>
            </div>

            <div className="invoxa-historial-actividad">
                <h2 className="invoxa-historial-seccion-titulo">Actividad reciente</h2>
                <div className="invoxa-historial-lista">
                    {listaFiltrada.length === 0 ? (
                        <p className="invoxa-historial-vacio">
                            {cargando ? 'Cargando actividad…' : 'No hay movimientos para mostrar.'}
                        </p>
                    ) : (
                        listaFiltrada.map((item, indice) => (
                            <div className="invoxa-historial-item" key={`${item.tipo}-${item.fecha}-${indice}`}>
                                <div className={`invoxa-historial-icono invoxa-historial-icono-${item.tipo}`}>
                                    <IconoTipo tipo={item.tipo} />
                                </div>
                                <div className="invoxa-historial-info">
                                    <div className="invoxa-historial-titulo-item">{item.titulo}</div>
                                    <div className="invoxa-historial-desc">{item.descripcion}</div>
                                    <div className="invoxa-historial-factura">
                                        Factura: {item.factura_num} Proveedor: {item.proveedor_nombre}
                                    </div>
                                    <div className="invoxa-historial-footer">
                                        <span className="invoxa-historial-meta"><IconoPersona />{item.usuario_nombre}</span>
                                        <span className="invoxa-historial-meta"><IconoReloj />{formatearFechaHora(item.fecha)}</span>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {hayMas && (
                    <div className="invoxa-cargar-mas">
                        <button
                            className="invoxa-btn invoxa-btn-secondary"
                            type="button"
                            disabled={cargando}
                            onClick={() => cargarPagina(cursor)}
                        >
                            {cargando ? 'Cargando…' : 'Cargar más movimientos'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
