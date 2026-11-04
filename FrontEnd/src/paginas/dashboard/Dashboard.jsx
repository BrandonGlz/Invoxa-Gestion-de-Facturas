// Portado de OldFrontEnd/Components/dashboard/{dashboard.html,Methods/dashboard.js}.
// Conserva: los 4 KPIs, el KPI "Pendientes" alimentado por
// /facturas/xml-pendientes/ (misma fuente que el badge del sidemenu, NO por
// la vista de KPIs), y las dos gráficas con etiquetas de valor siempre
// visibles. Las gráficas se portan de Chart.js a recharts (única librería de
// gráficas aprobada en este proyecto React); el plugin custom
// `pluginEtiquetasDatos` del original se reemplaza por <LabelList> con un
// render propio, que conserva el mismo criterio visual (blanco sobre el
// pastel, oscuro sobre las barras, ceros sin etiqueta).
import { useEffect, useState } from 'react';
import {
    Bar,
    BarChart,
    Cell,
    Legend,
    Pie,
    PieChart,
    LabelList,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { obtener } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { iconoDineroInvertido, iconoTotalFacturas } from '@/assets/iconos/comunes/index.js';
import { iconoFacturasPagadas, iconoFacturasPendientes } from '@/assets/iconos/dashboard/index.js';
import './Dashboard.css';

// Formatea un monto con separadores de miles y 2 decimales fijos, estilo
// es-MX: "$1,234,567.89" en vez del "$1234567.89" crudo del backend.
function formatearMoneda(valor) {
    return `$${Number(valor || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const COLOR_POR_ESTADO = {
    Recibida: '#2a4a7f',
    Autorizada: '#1f8a48',
    'Pendiente de pago': '#a9781f',
    Pagada: '#8a5cc0',
    Rechazada: '#c0392b',
    Vencida: '#8a5a1f',
};
const COLOR_ESTADO_FALLBACK = '#9aa0ad';

// Etiqueta de valor sobre cada barra, en oscuro. Los ceros no se etiquetan:
// solo agregarían ruido visual sobre una barra de altura cero.
function EtiquetaBarra(props) {
    const { x, y, width, value } = props;
    if (!value) return null;
    return (
        <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={14} fontWeight="bold" fill="#2c3550">
            {value}
        </text>
    );
}

// Etiqueta de valor sobre cada rebanada del pastel, en blanco (fondo sólido
// del color de la rebanada). Los ceros no se etiquetan.
function etiquetaPastel({ cx, cy, midAngle, innerRadius, outerRadius, value }) {
    if (!value) return null;
    const RADIAN = Math.PI / 180;
    const radio = innerRadius + (outerRadius - innerRadius) * 0.6;
    const x = cx + radio * Math.cos(-midAngle * RADIAN);
    const y = cy + radio * Math.sin(-midAngle * RADIAN);
    return (
        <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="middle" fontSize={14} fontWeight="bold">
            {value}
        </text>
    );
}

export default function Dashboard() {
    const [kpis, setKpis] = useState({ total_facturas: 0, facturas_pagadas: 0, dinero_invertido: 0 });
    const [pendientes, setPendientes] = useState(0);
    const [datosBarras, setDatosBarras] = useState([]);
    const [datosPastel, setDatosPastel] = useState([]);

    useEffect(() => {
        let cancelado = false;

        async function cargarTodo() {
            try {
                const data = await obtener(Endpoints.kpiFacturas);
                const info = Array.isArray(data) ? data[0] : data;
                if (!cancelado && info) setKpis(info);
            } catch (error) {
                console.error('Error al cargar KPIs de facturas:', error);
            }

            try {
                // El KPI "Pendientes" NO sale de la vista de KPIs: usa la misma
                // fuente que el badge "Pendientes" del sidemenu, a propósito.
                const datos = await obtener(Endpoints.xmlPendientes);
                if (!cancelado) setPendientes(Array.isArray(datos) ? datos.length : 0);
            } catch (error) {
                console.error('Error al cargar el KPI de pendientes:', error);
            }

            try {
                const data = await obtener(Endpoints.graficaBarras);
                const lista = Array.isArray(data) ? data : [data].filter(Boolean);
                if (!cancelado) {
                    setDatosBarras(lista.map((item) => ({
                        mes: item.mes || 'N/A',
                        cantidad_facturas: item.cantidad_facturas || 0,
                    })));
                }
            } catch (error) {
                console.error('Error al cargar la gráfica de barras:', error);
            }

            try {
                const data = await obtener(Endpoints.graficaPastel);
                const lista = Array.isArray(data) ? data : [data].filter(Boolean);
                if (!cancelado) {
                    setDatosPastel(lista.map((item) => ({
                        estado_factura: item.estado_factura || 'N/A',
                        cantidad_facturas: item.cantidad_facturas || 0,
                    })));
                }
            } catch (error) {
                console.error('Error al cargar la gráfica de pastel:', error);
            }
        }

        cargarTodo();
        return () => { cancelado = true; };
    }, []);

    return (
        <div className="invoxa-dashboard-page">
            <div className="invoxa-dashboard-kpi">
                <div className="kpi-card kpi-azul">
                    <div className="kpi-top">
                        <span className="kpi-title">Total de facturas</span>
                        <span className="kpi-icon">
                            <img src={iconoTotalFacturas} alt="Total facturas" />
                        </span>
                    </div>
                    <p className="kpi-value">{kpis.total_facturas || 0}</p>
                </div>

                <div className="kpi-card kpi-naranja">
                    <div className="kpi-top">
                        <span className="kpi-title">Facturas pendientes</span>
                        <span className="kpi-icon">
                            <img src={iconoFacturasPendientes} alt="Facturas pendientes" />
                        </span>
                    </div>
                    <p className="kpi-value">{pendientes}</p>
                </div>

                <div className="kpi-card kpi-verde">
                    <div className="kpi-top">
                        <span className="kpi-title">Facturas pagadas</span>
                        <span className="kpi-icon">
                            <img src={iconoFacturasPagadas} alt="Facturas pagadas" />
                        </span>
                    </div>
                    <p className="kpi-value">{kpis.facturas_pagadas || 0}</p>
                </div>

                <div className="kpi-card kpi-morado">
                    <div className="kpi-top">
                        <span className="kpi-title">Dinero invertido</span>
                        <span className="kpi-icon">
                            <img src={iconoDineroInvertido} alt="Dinero invertido" />
                        </span>
                    </div>
                    <p className="kpi-value">{formatearMoneda(kpis.dinero_invertido)}</p>
                </div>
            </div>

            <div className="invoxa-dashboard-charts">
                <div className="chart-card">
                    <h3 className="chart-title">Facturas por mes</h3>
                    <div className="chart-wrap">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={datosBarras} margin={{ top: 24, right: 12, left: 0, bottom: 0 }}>
                                <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                                <Tooltip />
                                <Bar dataKey="cantidad_facturas" name="Facturas por mes" fill="#386bc0" radius={[4, 4, 0, 0]}>
                                    <LabelList dataKey="cantidad_facturas" content={EtiquetaBarra} />
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
                <div className="chart-card">
                    <h3 className="chart-title">Estado de facturas</h3>
                    <div className="chart-wrap">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Tooltip />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Pie
                                    data={datosPastel}
                                    dataKey="cantidad_facturas"
                                    nameKey="estado_factura"
                                    outerRadius="80%"
                                    label={etiquetaPastel}
                                    labelLine={false}
                                >
                                    {datosPastel.map((entrada) => (
                                        <Cell
                                            key={entrada.estado_factura}
                                            fill={COLOR_POR_ESTADO[entrada.estado_factura] || COLOR_ESTADO_FALLBACK}
                                        />
                                    ))}
                                </Pie>
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>
        </div>
    );
}
