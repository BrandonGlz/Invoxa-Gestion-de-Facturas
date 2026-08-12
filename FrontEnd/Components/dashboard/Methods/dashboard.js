const CONFIG = {
    metodo: 'GET',
    rutas: {
        kpis: 'http://localhost:8000/api/kpis/facturas/',
        barras: 'http://localhost:8000/api/kpis/barras/',
        pastel: 'http://localhost:8000/api/kpis/pastel/',
        xmlPendientes: 'http://localhost:8000/api/facturas/xml-pendientes/'
    }
};

const RUTA_LOGIN = "/Invoxa/FrontEnd/Components/login/login.html";

const consumirApi = async (url) => {
    try {
        const peticion = await fetch(url, {
            method: CONFIG.metodo,
            // Sin la cookie de sesión el backend responde 401 a todo.
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' }
        });

        // 401: la sesión del servidor caducó (o nunca existió). Se limpia el
        // rastro local y se vuelve al login, igual que el resto de módulos.
        if (peticion.status === 401) {
            sessionStorage.removeItem('invoxa_session');
            window.location.replace(RUTA_LOGIN);
            throw new Error("Tu sesión expiró.");
        }

        if (!peticion.ok) throw new Error(`HTTP Error: ${peticion.status}`);
        
        const respuestaCruda = await peticion.text();
        return JSON.parse(respuestaCruda);
    } catch (error) {
        console.error(`Fallo crítico al consumir ${url}:`, error);
        return null;
    }
};

const cargarKpis = async () => {
    let data = await consumirApi(CONFIG.rutas.kpis);
    
    if (!data) {
        data = { total_facturas: 0, facturas_pendientes: 0, facturas_pagadas: 0, dinero_invertido: 0 };
    }

    const info = Array.isArray(data) ? data[0] : data;

    if (info) {
        document.getElementById('kpi-total').textContent = info.total_facturas || 0;
        document.getElementById('kpi-pagadas').textContent = info.facturas_pagadas || 0;
        document.getElementById('kpi-invertido').textContent = `$${info.dinero_invertido || 0}`;
    }
};

// El KPI de pendientes sale del mismo endpoint que alimenta el badge del
// submenú PENDIENTES, para que ambos números siempre coincidan.
const cargarKpiPendientes = async () => {
    const datos = await consumirApi(CONFIG.rutas.xmlPendientes);
    const cantidad = Array.isArray(datos) ? datos.length : 0;
    document.getElementById('kpi-pendientes').textContent = cantidad;
};

// Plugin propio de Chart.js para pintar el valor encima de cada barra/rebanada,
// visible siempre y no solo al pasar el mouse. Se escribe a mano porque el
// proyecto no admite librerías de terceros nuevas (ver 1-reglas.md).
const pluginEtiquetasDatos = {
    id: 'etiquetasDatos',
    afterDatasetsDraw(chart) {
        const ctx = chart.ctx;
        const esPastel = chart.config.type === 'pie';

        chart.data.datasets.forEach((dataset, indiceDataset) => {
            const elementos = chart.getDatasetMeta(indiceDataset).data;

            elementos.forEach((elemento, indice) => {
                const valor = dataset.data[indice];

                // Los meses/estados en cero no se etiquetan: solo agregarían
                // ruido visual sobre una barra de altura cero.
                if (valor === 0 || valor === null || valor === undefined) return;

                // tooltipPosition() es nativo tanto de BarElement como de
                // ArcElement, así que sirve para las dos gráficas sin ramificar.
                const posicion = elemento.tooltipPosition();
                const offsetY = esPastel ? 0 : -4;

                ctx.save();
                ctx.fillStyle = esPastel ? '#ffffff' : '#2c3550';
                ctx.font = 'bold 12px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = esPastel ? 'middle' : 'bottom';
                ctx.fillText(valor, posicion.x, posicion.y + offsetY);
                ctx.restore();
            });
        });
    }
};

const cargarGraficaBarras = async () => {
    let data = await consumirApi(CONFIG.rutas.barras);
    
    if (!data) {
        data = [
            { mes: 'Enero', cantidad_facturas: 0 },
            { mes: 'Febrero', cantidad_facturas: 0 },
            { mes: 'Marzo', cantidad_facturas: 0 }
        ];
    }

    const listaDatos = Array.isArray(data) ? data : [data];

    const canvas = document.getElementById('graficaBarras');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: listaDatos.map(item => item.mes || 'N/A'),
            datasets: [{
                label: 'Facturas por mes',
                data: listaDatos.map(item => item.cantidad_facturas || 0),
                backgroundColor: '#386bc0',
                borderRadius: 4
            }]
        },
        options: { responsive: true, maintainAspectRatio: false },
        plugins: [pluginEtiquetasDatos]
    });
};

const COLOR_POR_ESTADO = {
    'Recibida': '#2a4a7f',
    'Autorizada': '#1f8a48',
    'Pendiente de pago': '#a9781f',
    'Pagada': '#8a5cc0',
    'Rechazada': '#c0392b',
    'Vencida': '#8a5a1f'
};
const COLOR_ESTADO_FALLBACK = '#9aa0ad';

const cargarGraficaPastel = async () => {
    let data = await consumirApi(CONFIG.rutas.pastel);
    
    if (!data) {
        data = [
            { estado_factura: 'Sin datos', cantidad_facturas: 0 }
        ];
    }

    const listaDatos = Array.isArray(data) ? data : [data];

    const canvas = document.getElementById('graficaPastel');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    new Chart(ctx, {
        type: 'pie',
        data: {
            labels: listaDatos.map(item => item.estado_factura || 'N/A'),
            datasets: [{
                data: listaDatos.map(item => item.cantidad_facturas || 0),
                backgroundColor: listaDatos.map(item => COLOR_POR_ESTADO[item.estado_factura] || COLOR_ESTADO_FALLBACK),
                borderWidth: 1
            }]
        },
        options: { responsive: true, maintainAspectRatio: false },
        plugins: [pluginEtiquetasDatos]
    });
};

// El loader (Js/Servicios.js) llama a init() después de inyectar el HTML en el
// DOM, así que el markup ya está disponible: no hace falta esperar.
export async function init() {
    await cargarKpis();
    await cargarKpiPendientes();
    await cargarGraficaBarras();
    await cargarGraficaPastel();
}