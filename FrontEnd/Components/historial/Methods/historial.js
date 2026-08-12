const URL_API_KPIS = "http://localhost:8000/api/kpis/historial/";
const URL_API_TABLA = "http://localhost:8000/api/historial/tabla/";

import { escaparHtml } from "../../../Js/Escapar.js";
import { formatearFechaHora } from "../../../Js/Fechas.js";

// Iconos en línea (SVG) por tipo de movimiento: todavía no hay assets .png
// descargados para este módulo, así que se implementan aquí mismo. Al llegar
// los definitivos, basta con cambiar ICONOS_TIPO por <img> y quitar este bloque.
const ICONOS_TIPO = {
    REC: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M3 7l9 6 9-6"></path></svg>',
    AUT: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l2.5 2.5L16 9.5"></path></svg>',
    REA: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path></svg>',
    PAG: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v7M9 11l3 3 3-3"></path></svg>',
    MOD: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>',
};

const ICONO_PERSONA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"></circle><path d="M5 20c1.5-4 5-5.5 7-5.5s5.5 1.5 7 5.5"></path></svg>';
const ICONO_RELOJ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3.5 2"></path></svg>';

// Estado en memoria: los movimientos ya descargados, para filtrar en el
// cliente sin volver a pedirle nada al servidor (mismo patrón que facturas/usuarios).
let historialCompleto = [];

// Paginación por cursor (keyset): el historial es cronológico y crece por
// arriba, así que en vez de un número de página se manda la fecha del último
// movimiento mostrado y el backend devuelve los anteriores a esa.
let cursorHistorial = null;
let hayMasHistorial = false;
let cargandoHistorial = false;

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

const RUTA_LOGIN = "/Invoxa/FrontEnd/Components/login/login.html";

// 401: la sesión del servidor caducó (o nunca existió). Se limpia el rastro
// local y se vuelve al login, igual que el resto de módulos.
function redirigirSiSesionExpiro(respuesta) {
    if (respuesta.status !== 401) return false;
    sessionStorage.removeItem('invoxa_session');
    window.location.replace(RUTA_LOGIN);
    return true;
}

async function cargarKpis() {
    let info = null;

    try {
        const respuesta = await fetch(URL_API_KPIS, { credentials: 'include' });
        if (redirigirSiSesionExpiro(respuesta)) return;
        if (!respuesta.ok) throw new Error("La API de KPIs de historial respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        info = Array.isArray(datos) ? datos[0] : datos;
    } catch (error) {
        console.error("Error al cargar KPIs de historial:", error);
    }

    pintarKpis(info);
}

// Trae una página del historial. Con `reiniciar` (primera carga) descarta lo
// que había y pide sin cursor; sin él, pide lo anterior al último movimiento
// que ya se tiene y lo concatena.
async function cargarActividad({ reiniciar = true } = {}) {
    if (cargandoHistorial) return;
    cargandoHistorial = true;

    if (reiniciar) {
        historialCompleto = [];
        cursorHistorial = null;
        hayMasHistorial = false;
    }

    try {
        const url = cursorHistorial
            ? `${URL_API_TABLA}?fecha_cursor=${encodeURIComponent(cursorHistorial)}`
            : URL_API_TABLA;

        const respuesta = await fetch(url, { credentials: 'include' });
        if (redirigirSiSesionExpiro(respuesta)) return;
        if (!respuesta.ok) throw new Error("La API de historial respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        const resultados = Array.isArray(datos?.resultados) ? datos.resultados : [];

        historialCompleto = historialCompleto.concat(resultados);
        cursorHistorial = datos?.fecha_cursor || null;
        // Sin cursor de vuelta no hay por dónde seguir, aunque el backend diga
        // que quedan más.
        hayMasHistorial = Boolean(datos?.hay_mas) && Boolean(cursorHistorial);
    } catch (error) {
        console.error("Error al cargar la actividad reciente:", error);
        hayMasHistorial = false;
    } finally {
        cargandoHistorial = false;
    }

    aplicarFiltrosHistorial();
    actualizarBotonCargarMas();
}

function actualizarBotonCargarMas() {
    const boton = document.getElementById("btnCargarMasHistorial");
    if (!boton) return;

    boton.hidden = !hayMasHistorial;
    boton.disabled = cargandoHistorial;
    boton.textContent = cargandoHistorial ? "Cargando…" : "Cargar más movimientos";
}

async function cargarMasHistorial() {
    const boton = document.getElementById("btnCargarMasHistorial");
    if (boton) {
        boton.disabled = true;
        boton.textContent = "Cargando…";
    }
    await cargarActividad({ reiniciar: false });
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

function pintarLista(lista) {
    const contenedor = document.getElementById("historialLista");
    if (!contenedor) return;

    if (!lista || lista.length === 0) {
        contenedor.innerHTML = `<p class="invoxa-historial-vacio">No hay movimientos para mostrar.</p>`;
        return;
    }

    contenedor.innerHTML = lista.map(item => `
        <div class="invoxa-historial-item">
            <div class="invoxa-historial-icono invoxa-historial-icono-${escaparHtml(item.tipo)}">
                ${ICONOS_TIPO[item.tipo] || ""}
            </div>
            <div class="invoxa-historial-info">
                <div class="invoxa-historial-titulo-item">${escaparHtml(item.titulo)}</div>
                <div class="invoxa-historial-desc">${escaparHtml(item.descripcion)}</div>
                <div class="invoxa-historial-factura">Factura: ${escaparHtml(item.factura_num)} Proveedor: ${escaparHtml(item.proveedor_nombre)}</div>
                <div class="invoxa-historial-footer">
                    <span class="invoxa-historial-meta">${ICONO_PERSONA}${escaparHtml(item.usuario_nombre)}</span>
                    <span class="invoxa-historial-meta">${ICONO_RELOJ}${formatearFechaHora(item.fecha)}</span>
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
    document.getElementById("btnCargarMasHistorial")?.addEventListener("click", cargarMasHistorial);

    document.addEventListener("click", (e) => {
        const panel = document.getElementById("filtroPanelHistorial");
        if (!panel || !panel.classList.contains("invoxa-filtro-abierto")) return;
        if (!e.target.closest(".invoxa-filtro-wrapper")) cerrarPanelFiltro();
    });
}
