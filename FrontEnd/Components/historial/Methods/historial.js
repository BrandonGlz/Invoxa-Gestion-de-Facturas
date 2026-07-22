const URL_API_KPIS = "http://localhost:8000/api/kpis/historial/";
const URL_API_TABLA = "http://localhost:8000/api/historial/tabla/";

// Iconos en línea (SVG) por tipo de movimiento: todavía no hay assets .png
// descargados para este módulo, así que se implementan aquí mismo. Al llegar
// los definitivos, basta con cambiar ICONOS_TIPO por <img> y quitar este bloque.
const ICONOS_TIPO = {
    REC: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M3 7l9 6 9-6"></path></svg>',
    AUT: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l2.5 2.5L16 9.5"></path></svg>',
    REA: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path></svg>',
    PAG: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v7M9 11l3 3 3-3"></path></svg>',
};

const ICONO_PERSONA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"></circle><path d="M5 20c1.5-4 5-5.5 7-5.5s5.5 1.5 7 5.5"></path></svg>';
const ICONO_RELOJ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3.5 2"></path></svg>';

// Estado en memoria: la lista completa de movimientos, para filtrar en el
// cliente sin volver a pedirle nada al servidor (mismo patrón que facturas/usuarios).
let historialCompleto = [];

let filtrosHistorial = {
    tipo: "",
    usarFecha: false,
    fechaDesde: "",
    fechaHasta: "",
};

export function init() {
    configurarEventos();
    cargarKpis();
    cargarActividad();
}

// Llamadas a la API

async function cargarKpis() {
    let info = null;

    try {
        const respuesta = await fetch(URL_API_KPIS);
        if (!respuesta.ok) throw new Error("La API de KPIs de historial respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        info = Array.isArray(datos) ? datos[0] : datos;
    } catch (error) {
        console.error("Error al cargar KPIs de historial:", error);
    }

    pintarKpis(info);
}

async function cargarActividad() {
    try {
        const respuesta = await fetch(URL_API_TABLA);
        if (!respuesta.ok) throw new Error("La API de historial respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        historialCompleto = Array.isArray(datos) ? datos : [];
    } catch (error) {
        console.error("Error al cargar la actividad reciente:", error);
        historialCompleto = [];
    }

    aplicarFiltrosHistorial();
}

// Pintado

function pintarKpis(info) {
    const kpis = info || {};

    document.getElementById("kpiRegistrado").textContent = kpis.registrado ?? 0;
    document.getElementById("kpiAutorizado").textContent = kpis.autorizado ?? 0;
    document.getElementById("kpiRechazado").textContent = kpis.rechazado ?? 0;
    document.getElementById("kpiPagado").textContent = kpis.pagado ?? 0;

    document.getElementById("iconoKpiRegistrado").innerHTML = ICONOS_TIPO.REC;
    document.getElementById("iconoKpiAutorizado").innerHTML = ICONOS_TIPO.AUT;
    document.getElementById("iconoKpiRechazado").innerHTML = ICONOS_TIPO.REA;
    document.getElementById("iconoKpiPagado").innerHTML = ICONOS_TIPO.PAG;
}

function formatearFecha(valor) {
    if (!valor) return "";

    // El backend guarda y sirve en UTC (TZ=UTC en la bd de movimientos); si el
    // string no trae designador de zona, el navegador lo tomaría como hora
    // local, adelantando/atrasando lo que se muestra.
    const traeZonaHoraria = /[zZ]|[+-]\d{2}:?\d{2}$/.test(valor);
    const fecha = new Date(traeZonaHoraria ? valor : `${valor}Z`);
    if (Number.isNaN(fecha.getTime())) return "";

    const pad = (n) => String(n).padStart(2, "0");
    return `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())} ${pad(fecha.getHours())}:${pad(fecha.getMinutes())}`;
}

function pintarLista(lista) {
    const contenedor = document.getElementById("historialLista");
    if (!contenedor) return;

    if (!lista || lista.length === 0) {
        contenedor.innerHTML = `<p class="invoxa-historial-vacio">No hay movimientos para mostrar.</p>`;
        return;
    }

    contenedor.innerHTML = lista.map(item => `
        <div class="invoxa-historial-item">
            <div class="invoxa-historial-icono invoxa-historial-icono-${item.tipo}">
                ${ICONOS_TIPO[item.tipo] || ""}
            </div>
            <div class="invoxa-historial-info">
                <div class="invoxa-historial-titulo-item">${item.titulo ?? ""}</div>
                <div class="invoxa-historial-desc">${item.descripcion ?? ""}</div>
                <div class="invoxa-historial-factura">Factura: ${item.factura_folio ?? ""} Proveedor: ${item.proveedor_nombre ?? ""}</div>
                <div class="invoxa-historial-footer">
                    <span class="invoxa-historial-meta">${ICONO_PERSONA}${item.usuario_nombre ?? ""}</span>
                    <span class="invoxa-historial-meta">${ICONO_RELOJ}${formatearFecha(item.fecha)}</span>
                </div>
            </div>
        </div>
    `).join("");
}

// Panel de filtros: abrir/cerrar, aplicar y limpiar (mismo patrón que en Facturas).

function togglePanelFiltro() {
    document.getElementById("filtroPanelHistorial").classList.toggle("invoxa-filtro-abierto");
}

function cerrarPanelFiltro() {
    document.getElementById("filtroPanelHistorial").classList.remove("invoxa-filtro-abierto");
}

function aplicarFiltrosHistorial() {
    const filtrados = historialCompleto.filter(item => {
        const coincideTipo = filtrosHistorial.tipo === "" || item.tipo === filtrosHistorial.tipo;
        const coincideFecha = coincideRangoFecha(item);
        return coincideTipo && coincideFecha;
    });

    pintarLista(filtrados);
}

// Revisa si un movimiento entra en el rango de fechas del panel, comparando
// solo la parte de fecha (YYYY-MM-DD) de su timestamp.
function coincideRangoFecha(item) {
    const { usarFecha, fechaDesde, fechaHasta } = filtrosHistorial;

    if (!usarFecha) return true;
    if (!fechaDesde && !fechaHasta) return true;
    if (!item.fecha) return false;

    const fecha = String(item.fecha).split("T")[0];
    if (fechaDesde && fecha < fechaDesde) return false;
    if (fechaHasta && fecha > fechaHasta) return false;
    return true;
}

function aplicarFiltrosPanel() {
    filtrosHistorial = {
        tipo: document.getElementById("filtroHistorialEstado").value,
        usarFecha: document.getElementById("filtroHistorialChkFecha").checked,
        fechaDesde: document.getElementById("filtroHistorialFechaDesde").value,
        fechaHasta: document.getElementById("filtroHistorialFechaHasta").value,
    };

    aplicarFiltrosHistorial();
    cerrarPanelFiltro();
}

function limpiarFiltrosPanel() {
    document.getElementById("filtroHistorialEstado").value = "";
    document.getElementById("filtroHistorialChkFecha").checked = false;
    document.getElementById("filtroHistorialFechaDesde").value = "";
    document.getElementById("filtroHistorialFechaHasta").value = "";

    filtrosHistorial = { tipo: "", usarFecha: false, fechaDesde: "", fechaHasta: "" };

    aplicarFiltrosHistorial();
}

// Eventos

function configurarEventos() {
    document.getElementById("btnFiltroHistorial")?.addEventListener("click", (e) => {
        e.stopPropagation();
        togglePanelFiltro();
    });

    document.getElementById("btnAplicarFiltroHistorial")?.addEventListener("click", aplicarFiltrosPanel);
    document.getElementById("btnLimpiarFiltroHistorial")?.addEventListener("click", limpiarFiltrosPanel);

    document.addEventListener("click", (e) => {
        const panel = document.getElementById("filtroPanelHistorial");
        if (!panel || !panel.classList.contains("invoxa-filtro-abierto")) return;
        if (!e.target.closest(".invoxa-filtro-wrapper")) cerrarPanelFiltro();
    });
}
