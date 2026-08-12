import { descargarArchivo } from "../../../Js/Descargas.js";
import { mostrarToast } from "../../../Js/Alertas.js";
import { escaparHtml } from "../../../Js/Escapar.js";
import { mensajeErrorSeguro } from "../../../Js/Errores.js";
import { formatearFechaHora } from "../../../Js/Fechas.js";
// El backend notifica la generación y la descarga de reportes; sin este refresco
// el badge de la campana esperaría hasta 45 s (el sondeo del header).
import { refrescarNotificaciones } from "../../header/Methods/header.js";

const URL_API_KPIS = "http://localhost:8000/api/kpis/reportes/";
const URL_API_REPORTES = "http://localhost:8000/api/reportes/";
const URL_API_PROVEEDORES = "http://localhost:8000/api/proveedores/";
const URL_API_GENERAR_SISTEMA = "http://localhost:8000/api/reportes/generar-sistema/";
const URL_API_GENERAR_PERSONAL = "http://localhost:8000/api/reportes/generar-personal/";
const URL_API_PROGRAMAR_SISTEMA = "http://localhost:8000/api/reportes/programar-sistema/";
const URL_API_PROGRAMAR_PERSONAL = "http://localhost:8000/api/reportes/programar-personal/";
const URL_API_DESCARGAR = (num) => `http://localhost:8000/api/reportes/${num}/descargar/`;

const ICONOS = {
    descargar: "/Invoxa/FrontEnd/Api/content/reportes/descargar_reporte.png",
};

const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const MESES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

let proveedoresCompletos = [];

function obtenerSesion() {
    const bruto = sessionStorage.getItem('invoxa_session');
    if (!bruto) return null;
    try {
        return JSON.parse(bruto);
    } catch {
        return null;
    }
}

// Ruta de login, la misma que usa Js/Main.js cuando no hay sesión activa.
const RUTA_LOGIN = "/Invoxa/FrontEnd/Components/login/login.html";

// Roles que pueden tocar la programación de reportes de nivel sistema.
const ROLES_CONFIG_SISTEMA = ['ADM', 'GDA'];

async function peticionJson(url, opciones) {
    // credentials:'include' manda la cookie de sesión del backend; sin ella
    // todas las llamadas responderían 401.
    const respuesta = await fetch(url, { ...opciones, credentials: 'include' });

    // 401: la sesión del servidor caducó (o nunca existió). No hay nada que
    // mostrar, se limpia el rastro local y se vuelve al login.
    if (respuesta.status === 401) {
        sessionStorage.removeItem('invoxa_session');
        window.location.replace(RUTA_LOGIN);
        throw new Error("Tu sesión expiró.");
    }

    const tipoContenido = respuesta.headers.get("content-type") || "";

    if (!tipoContenido.includes("application/json")) {
        throw new Error(mensajeErrorSeguro(
            respuesta.status,
            `El servidor respondió con estado ${respuesta.status} y no devolvió JSON.`
        ));
    }

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
        // mensajeErrorSeguro deja pasar los mensajes de negocio (400/403/404) y
        // reemplaza los de 5xx, que pueden traer una traza del backend.
        throw new Error(mensajeErrorSeguro(respuesta.status, resultado.error));
    }

    return resultado;
}

export function init() {
    configurarEventos();
    configurarModalGeneracion("config");
    configurarModalGeneracion("generar");
    cargarKpis();
    cargarReportes();
    cargarProveedores();
}

// Llamadas a la API

async function cargarKpis() {
    let info = null;

    try {
        const respuesta = await fetch(URL_API_KPIS, { credentials: 'include' });
        if (!respuesta.ok) throw new Error("La API de KPIs respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        info = Array.isArray(datos) ? datos[0] : datos;
    } catch (error) {
        console.error("Error al cargar KPIs de reportes:", error);
    }

    pintarKpis(info);
}

async function cargarReportes() {
    let lista = [];

    try {
        const respuesta = await fetch(URL_API_REPORTES, { credentials: 'include' });
        if (!respuesta.ok) throw new Error("La API de reportes respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        lista = Array.isArray(datos) ? datos : [];
    } catch (error) {
        console.error("Error al cargar reportes:", error);
    }

    pintarTabla(lista);
}

async function cargarProveedores() {
    try {
        const respuesta = await fetch(URL_API_PROVEEDORES, { credentials: 'include' });
        if (!respuesta.ok) throw new Error("La API de proveedores respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        proveedoresCompletos = Array.isArray(datos) ? datos : [];
    } catch (error) {
        console.error("Error al cargar proveedores:", error);
        proveedoresCompletos = [];
    }

    pintarChecklistProveedores("config");
    pintarChecklistProveedores("generar");
}

// Pintado

function pintarKpis(info) {
    const kpis = info || {};

    document.getElementById("kpiTotalReportes").textContent = kpis.total_reportes ?? 0;
    document.getElementById("kpiTotalFacturas").textContent = kpis.total_facturas ?? 0;
    document.getElementById("kpiTotalProveedores").textContent = kpis.total_proveedores ?? 0;
    document.getElementById("kpiDineroInvertido").textContent = formatearMoneda(kpis.dinero_invertido);
}

function pintarTabla(lista) {
    const cuerpo = document.getElementById("reportesTableBody");
    if (!cuerpo) return;

    cuerpo.innerHTML = "";

    if (!lista || lista.length === 0) {
        cuerpo.innerHTML = `
            <tr class="invoxa-tabla-vacio">
                <td colspan="6">No se encontraron reportes.</td>
            </tr>
        `;
        return;
    }

    lista.forEach(reporte => {
        const fila = document.createElement("tr");

        fila.innerHTML = `
            <td>${escaparHtml(obtenerNombre(reporte))}</td>
            <td>${escaparHtml(obtenerProveedores(reporte))}</td>
            <td>${formatearFechaHora(obtenerFecha(reporte))}</td>
            <td>${formatearMoneda(obtenerMontoTotal(reporte))}</td>
            <td>${escaparHtml(obtenerFacturas(reporte))}</td>
            <td>
                <div class="invoxa-acciones-celda">
                    ${crearBotonDescargar(obtenerNumero(reporte))}
                </div>
            </td>
        `;

        cuerpo.appendChild(fila);
    });
}

function obtenerCampo(objeto, ...claves) {
    for (const clave of claves) {
        if (objeto[clave] !== undefined && objeto[clave] !== null) {
            return objeto[clave];
        }
    }
    return "";
}

function obtenerNumero(reporte) {
    return obtenerCampo(reporte, "numero_reporte", "Numero_reporte");
}

function obtenerNombre(reporte) {
    return obtenerCampo(reporte, "Nombre de reporte", "nombre_de_reporte");
}

function obtenerProveedores(reporte) {
    return obtenerCampo(reporte, "proveedores", "Proveedores");
}

function obtenerFecha(reporte) {
    return obtenerCampo(reporte, "Fecha de generación", "fecha_de_generación");
}

function obtenerMontoTotal(reporte) {
    return obtenerCampo(reporte, "Monto total", "monto_total") || 0;
}

function obtenerFacturas(reporte) {
    return obtenerCampo(reporte, "facturas", "Facturas") || 0;
}

function crearBotonDescargar(numeroReporte) {
    return `
        <button class="invoxa-btn-accion" data-accion="descargar" data-codigo="${numeroReporte}">
            <img src="${ICONOS.descargar}" alt="descargar">
        </button>
    `;
}

function pintarChecklistProveedores(prefijo) {
    const contenedor = document.getElementById(`${prefijo}ProveedoresLista`);
    if (!contenedor) return;

    contenedor.innerHTML = "";

    proveedoresCompletos.forEach(proveedor => {
        const numero = obtenerCampo(proveedor, "numero_proveedor", "Numero_proveedor");
        const nombre = obtenerCampo(proveedor, "nombre_proveedor", "Nombre_proveedor");

        const etiqueta = document.createElement("label");
        etiqueta.className = "invoxa-reportes-proveedor-check";
        etiqueta.innerHTML = `<input type="checkbox" value="${escaparHtml(numero)}" checked> ${escaparHtml(nombre)}`;
        contenedor.appendChild(etiqueta);
    });
}

function configurarChecklistProveedores(prefijo) {
    const master = document.getElementById(`${prefijo}TodosProveedores`);
    const lista = document.getElementById(`${prefijo}ProveedoresLista`);
    if (!master || !lista) return;

    master.addEventListener("change", () => {
        lista.querySelectorAll('input[type="checkbox"]').forEach(chk => {
            chk.checked = master.checked;
        });
    });

    lista.addEventListener("change", (e) => {
        if (e.target.tagName !== "INPUT") return;
        const todos = [...lista.querySelectorAll('input[type="checkbox"]')];
        master.checked = todos.length > 0 && todos.every(chk => chk.checked);
    });
}

function obtenerProveedoresSeleccionados(prefijo) {
    const lista = document.getElementById(`${prefijo}ProveedoresLista`);
    if (!lista) return [];
    return [...lista.querySelectorAll('input[type="checkbox"]:checked')].map(chk => chk.value);
}

function poblarDiasSemana(select) {
    if (!select || select.options.length > 0) return;
    DIAS_SEMANA.forEach(dia => {
        const opcion = document.createElement("option");
        opcion.value = dia.toLowerCase();
        opcion.textContent = dia;
        select.appendChild(opcion);
    });
}

function poblarHora(selectH, selectM) {
    if (selectH && selectH.options.length === 0) {
        for (let hora = 1; hora <= 12; hora++) {
            const opcion = document.createElement("option");
            opcion.value = hora;
            opcion.textContent = String(hora).padStart(2, "0");
            selectH.appendChild(opcion);
        }
    }

    if (selectM && selectM.options.length === 0) {
        for (let minuto = 0; minuto < 60; minuto += 5) {
            const opcion = document.createElement("option");
            opcion.value = minuto;
            opcion.textContent = String(minuto).padStart(2, "0");
            selectM.appendChild(opcion);
        }
    }
}

function establecerHoraPorDefecto(prefijo) {
    const selectH = document.getElementById(`${prefijo}HoraH`);
    const selectM = document.getElementById(`${prefijo}HoraM`);
    const selectAmPm = document.getElementById(`${prefijo}HoraAmPm`);

    if (selectH) selectH.value = 8;
    if (selectM) selectM.value = 0;
    if (selectAmPm) selectAmPm.value = "AM";
}

function obtenerHora24(prefijo) {
    const hora12 = parseInt(document.getElementById(`${prefijo}HoraH`).value, 10);
    const minutos = parseInt(document.getElementById(`${prefijo}HoraM`).value, 10);
    const ampm = document.getElementById(`${prefijo}HoraAmPm`).value;

    let hora24 = hora12 % 12;
    if (ampm === "PM") hora24 += 12;

    return `${String(hora24).padStart(2, "0")}:${String(minutos).padStart(2, "0")}`;
}

function formatearHora12(horaTexto) {
    if (!horaTexto) return "";
    const [horaStr, minutoStr] = horaTexto.split(":");
    let hora = parseInt(horaStr, 10);
    const ampm = hora >= 12 ? "PM" : "AM";
    hora = hora % 12 || 12;
    return `${String(hora).padStart(2, "0")}:${minutoStr} ${ampm}`;
}

function redondearMinuto(minuto) {
    return Math.round(minuto / 5) * 5 % 60;
}

function capitalizar(texto) {
    if (!texto) return "";
    return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function obtenerNombreProveedorPorId(id) {
    const proveedor = proveedoresCompletos.find(p => {
        const numero = obtenerCampo(p, "numero_proveedor", "Numero_proveedor");
        return String(numero) === String(id);
    });
    return proveedor ? obtenerCampo(proveedor, "nombre_proveedor", "Nombre_proveedor") : null;
}

function poblarDiaMes(selectDia, selectMes) {
    if (selectDia && selectDia.options.length === 0) {
        for (let dia = 1; dia <= 31; dia++) {
            const opcion = document.createElement("option");
            opcion.value = dia;
            opcion.textContent = dia;
            selectDia.appendChild(opcion);
        }
    }

    if (selectMes && selectMes.options.length === 0) {
        MESES.forEach((mes, indice) => {
            const opcion = document.createElement("option");
            opcion.value = indice + 1;
            opcion.textContent = mes;
            selectMes.appendChild(opcion);
        });
    }
}

function establecerValoresPorDefecto(prefijo) {
    const hoy = new Date();
    const diaHoy = hoy.getDate();
    const mesHoy = hoy.getMonth() + 1;
    const mesSiguiente = (mesHoy % 12) + 1;

    const selectDesdeDia = document.getElementById(`${prefijo}DesdeDia`);
    const selectDesdeMes = document.getElementById(`${prefijo}DesdeMes`);
    const selectHastaDia = document.getElementById(`${prefijo}HastaDia`);
    const selectHastaMes = document.getElementById(`${prefijo}HastaMes`);

    if (selectDesdeDia) selectDesdeDia.value = diaHoy;
    if (selectDesdeMes) selectDesdeMes.value = mesHoy;
    if (selectHastaDia) selectHastaDia.value = diaHoy;
    if (selectHastaMes) selectHastaMes.value = mesSiguiente;
}

function validarRangoMensual(prefijo) {
    const diaDesde = parseInt(document.getElementById(`${prefijo}DesdeDia`).value, 10);
    const mesDesde = parseInt(document.getElementById(`${prefijo}DesdeMes`).value, 10);
    const diaHasta = parseInt(document.getElementById(`${prefijo}HastaDia`).value, 10);
    const mesHasta = parseInt(document.getElementById(`${prefijo}HastaMes`).value, 10);

    const diferenciaMeses = (mesHasta - mesDesde + 12) % 12;

    if (diferenciaMeses > 1) {
        return "El rango mensual no puede abarcar más de un mes de diferencia.";
    }
    if (diferenciaMeses === 0 && diaHasta <= diaDesde) {
        return 'Dentro del mismo mes, el día "hasta" debe ser posterior al día "desde".';
    }
    return null;
}

async function obtenerProgramacionActiva(prefijo) {
    if (prefijo === "config") {
        try {
            const respuesta = await fetch(URL_API_PROGRAMAR_SISTEMA, { credentials: 'include' });
            if (!respuesta.ok) return null;
            return await respuesta.json();
        } catch (error) {
            console.error("Error al consultar la programación del sistema:", error);
            return null;
        }
    }

    const sesion = obtenerSesion();
    if (!sesion || !sesion.num) return null;

    try {
        const respuesta = await fetch(`${URL_API_PROGRAMAR_PERSONAL}?num_usuario=${sesion.num}`, { credentials: 'include' });
        if (!respuesta.ok) return null;
        return await respuesta.json();
    } catch (error) {
        console.error("Error al consultar tu programación:", error);
        return null;
    }
}

function formatearResumenProgramacion(programacion) {
    const nombreFrecuencia = programacion.frecuencia === "semanal" ? "Semanal" : "Diaria";
    const descripcionFrecuencia = programacion.frecuencia === "semanal"
        ? `Se genera un reporte cada ${capitalizar(programacion.dia_semana)}`
        : "Se genera un reporte nuevo todos los días";

    const nombresProveedores = (programacion.proveedores || [])
        .map(obtenerNombreProveedorPorId)
        .filter(Boolean);

    const itemsProveedores = nombresProveedores.length > 0
        ? nombresProveedores.map(nombre => `<li>${escaparHtml(nombre)}</li>`).join("")
        : `<li>${(programacion.proveedores || []).length} proveedor(es)</li>`;

    return `
        <div class="invoxa-reportes-resumen-fila">
            <span class="invoxa-reportes-resumen-etiqueta">Frecuencia: <strong class="invoxa-reportes-resumen-inline">${escaparHtml(nombreFrecuencia)}</strong></span>
            <span class="invoxa-reportes-resumen-valor">${escaparHtml(descripcionFrecuencia)}</span>
        </div>
        <div class="invoxa-reportes-resumen-fila">
            <span class="invoxa-reportes-resumen-etiqueta">Hora de generación</span>
            <span class="invoxa-reportes-resumen-valor">${escaparHtml(formatearHora12(programacion.hora))}</span>
        </div>
        <div class="invoxa-reportes-resumen-fila">
            <span class="invoxa-reportes-resumen-etiqueta">Proveedores incluidos</span>
            <ul class="invoxa-reportes-resumen-lista">${itemsProveedores}</ul>
        </div>
    `;
}

function precargarProgramacion(prefijo, programacion) {
    document.getElementById(`${prefijo}ChkMensual`).checked = false;
    document.getElementById(`${prefijo}ChkDiariaSemanal`).checked = true;
    document.getElementById(`${prefijo}Frecuencia`).value = programacion.frecuencia === "semanal" ? "semanal" : "diaria";
    if (programacion.dia_semana) {
        document.getElementById(`${prefijo}DiaEjecucion`).value = programacion.dia_semana;
    }

    const [horaStr, minutoStr] = (programacion.hora || "08:00").split(":");
    const hora24 = parseInt(horaStr, 10);
    const ampm = hora24 >= 12 ? "PM" : "AM";
    const hora12 = hora24 % 12 || 12;

    document.getElementById(`${prefijo}HoraH`).value = hora12;
    document.getElementById(`${prefijo}HoraM`).value = redondearMinuto(parseInt(minutoStr, 10));
    document.getElementById(`${prefijo}HoraAmPm`).value = ampm;

    const idsGuardados = new Set((programacion.proveedores || []).map(String));
    const lista = document.getElementById(`${prefijo}ProveedoresLista`);
    const master = document.getElementById(`${prefijo}TodosProveedores`);
    if (lista) {
        const casillas = [...lista.querySelectorAll('input[type="checkbox"]')];
        casillas.forEach(chk => { chk.checked = idsGuardados.has(chk.value); });
        if (master) master.checked = casillas.length > 0 && casillas.every(chk => chk.checked);
    }
}

function configurarModalGeneracion(prefijo) {
    const overlay = document.getElementById(`${prefijo}ModalOverlay`);
    if (!overlay) return;

    const chkDiariaSemanal = document.getElementById(`${prefijo}ChkDiariaSemanal`);
    const chkMensual = document.getElementById(`${prefijo}ChkMensual`);
    const filaFrecuencia = document.getElementById(`${prefijo}FilaFrecuencia`);
    const filaDia = document.getElementById(`${prefijo}FilaDia`);
    const filaMensual = document.getElementById(`${prefijo}FilaMensual`);
    const selectFrecuencia = document.getElementById(`${prefijo}Frecuencia`);
    const selectDia = document.getElementById(`${prefijo}DiaEjecucion`);
    const resumen = document.getElementById(`${prefijo}Resumen`);
    const resumenTexto = document.getElementById(`${prefijo}ResumenTexto`);
    const camposProgramacion = document.getElementById(`${prefijo}CamposProgramacion`);

    poblarDiasSemana(selectDia);
    poblarDiaMes(document.getElementById(`${prefijo}DesdeDia`), document.getElementById(`${prefijo}DesdeMes`));
    poblarDiaMes(document.getElementById(`${prefijo}HastaDia`), document.getElementById(`${prefijo}HastaMes`));
    poblarHora(document.getElementById(`${prefijo}HoraH`), document.getElementById(`${prefijo}HoraM`));
    establecerValoresPorDefecto(prefijo);
    establecerHoraPorDefecto(prefijo);

    function actualizarVisibilidad() {
        const esDiariaSemanal = chkDiariaSemanal.checked;
        const esMensual = chkMensual.checked;

        filaFrecuencia.classList.toggle("invoxa-oculto", !esDiariaSemanal);
        filaMensual.classList.toggle("invoxa-oculto", !esMensual);
        filaDia.classList.toggle("invoxa-oculto", !(esDiariaSemanal && selectFrecuencia.value === "semanal"));
    }

    chkDiariaSemanal.addEventListener("change", () => {
        if (chkDiariaSemanal.checked) chkMensual.checked = false;
        actualizarVisibilidad();
    });

    chkMensual.addEventListener("change", () => {
        if (chkMensual.checked) chkDiariaSemanal.checked = false;
        actualizarVisibilidad();
    });

    selectFrecuencia.addEventListener("change", actualizarVisibilidad);

    actualizarVisibilidad();
    configurarChecklistProveedores(prefijo);

    let programacionActual = null;

    const botonAbrir = document.getElementById(prefijo === "config" ? "btnConfig" : "btnGenerar");

    // El engrane configura la programación de nivel sistema (aplica a todos),
    // así que solo lo ven administración y gerencia de datos. El botón
    // "+ Generar" es de nivel personal y queda disponible para cualquier rol.
    if (prefijo === "config" && botonAbrir) {
        botonAbrir.hidden = !ROLES_CONFIG_SISTEMA.includes(obtenerSesion()?.rol_codigo);
    }

    const cerrar = () => overlay.classList.remove("invoxa-modal-abierto");

    botonAbrir?.addEventListener("click", async () => {
        programacionActual = await obtenerProgramacionActiva(prefijo);

        if (programacionActual) {
            resumenTexto.innerHTML = formatearResumenProgramacion(programacionActual);
            resumen.classList.remove("invoxa-oculto");
            camposProgramacion.classList.add("invoxa-oculto");
        } else {
            resumen.classList.add("invoxa-oculto");
            camposProgramacion.classList.remove("invoxa-oculto");
        }

        overlay.classList.add("invoxa-modal-abierto");
    });

    document.getElementById(`${prefijo}EditarProgramacion`)?.addEventListener("click", () => {
        resumen.classList.add("invoxa-oculto");
        camposProgramacion.classList.remove("invoxa-oculto");
        if (programacionActual) {
            precargarProgramacion(prefijo, programacionActual);
            actualizarVisibilidad();
        }
    });

    document.getElementById(`${prefijo}Cerrar`)?.addEventListener("click", cerrar);
    document.getElementById(`${prefijo}Cancelar`)?.addEventListener("click", cerrar);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cerrar();
    });

    const botonConfirmar = document.getElementById(prefijo === "config" ? "configGuardar" : "generarConfirmar");
    botonConfirmar?.addEventListener("click", () => {
        confirmarGeneracion(prefijo, {
            chkDiariaSemanal, chkMensual, selectFrecuencia, selectDia, cerrar,
        });
    });
}

async function confirmarGeneracion(prefijo, { chkDiariaSemanal, chkMensual, selectFrecuencia, selectDia, cerrar }) {
    if (!chkDiariaSemanal.checked && !chkMensual.checked) {
        mostrarToast("Selecciona un tipo de generación (Diaria o semanal / Mensual).", "error");
        return;
    }

    const proveedores = obtenerProveedoresSeleccionados(prefijo).map(Number);
    if (proveedores.length === 0) {
        mostrarToast("Selecciona al menos un proveedor.", "error");
        return;
    }

    const sesion = obtenerSesion();
    if (!sesion || !sesion.num) {
        mostrarToast("No se pudo identificar tu sesión. Vuelve a iniciar sesión e intenta de nuevo.", "error");
        return;
    }

    if (chkMensual.checked) {
        await generarReporteMensual(prefijo, proveedores, sesion, cerrar);
    } else {
        await programarReporteRecurrente(prefijo, proveedores, sesion, selectFrecuencia, selectDia, cerrar);
    }
}

async function generarReporteMensual(prefijo, proveedores, sesion, cerrar) {
    const error = validarRangoMensual(prefijo);
    if (error) {
        mostrarToast(error, "error");
        return;
    }

    const payload = {
        frecuencia: "mensual",
        dia_desde: document.getElementById(`${prefijo}DesdeDia`).value,
        mes_desde: document.getElementById(`${prefijo}DesdeMes`).value,
        dia_hasta: document.getElementById(`${prefijo}HastaDia`).value,
        mes_hasta: document.getElementById(`${prefijo}HastaMes`).value,
        proveedores: proveedores,
        num_usuario: sesion.num,
    };

    const url = prefijo === "config" ? URL_API_GENERAR_SISTEMA : URL_API_GENERAR_PERSONAL;

    try {
        const resultado = await peticionJson(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });

        mostrarToast(resultado.mensaje || "Reporte generado correctamente.", "exito");
        cerrar();
        cargarKpis();
        cargarReportes();
        refrescarNotificaciones();
    } catch (error) {
        console.error("Error al generar el reporte:", error);
        mostrarToast("No se pudo generar el reporte: " + error.message, "error");
    }
}

async function programarReporteRecurrente(prefijo, proveedores, sesion, selectFrecuencia, selectDia, cerrar) {
    const frecuencia = selectFrecuencia.value === "semanal" ? "semanal" : "diario";

    if (frecuencia === "semanal" && !selectDia.value) {
        mostrarToast("Selecciona el día de ejecución.", "error");
        return;
    }

    const payload = {
        frecuencia: frecuencia,
        dia_semana: frecuencia === "semanal" ? selectDia.value : null,
        hora: obtenerHora24(prefijo),
        proveedores: proveedores,
        num_usuario: sesion.num,
    };

    const url = prefijo === "config" ? URL_API_PROGRAMAR_SISTEMA : URL_API_PROGRAMAR_PERSONAL;

    try {
        const resultado = await peticionJson(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });

        mostrarToast(resultado.mensaje || "Programación guardada correctamente.", "exito");
        cerrar();
    } catch (error) {
        console.error("Error al guardar la programación:", error);
        mostrarToast("No se pudo guardar la programación: " + error.message, "error");
    }
}

// Formato

function formatearMoneda(valor) {
    return "$" + Number(valor || 0).toLocaleString("es-MX", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

// Eventos

function configurarEventos() {
    document.getElementById("reportesTableBody")?.addEventListener("click", (e) => {
        const boton = e.target.closest(".invoxa-btn-accion");
        if (!boton) return;

        const accion = boton.dataset.accion;
        const codigo = boton.dataset.codigo;

        if (accion === "descargar") {
            descargarReporte(codigo);
        }
    });
}

// Igual que en facturas.js: descargarArchivo() no distingue éxito de error, así
// que el refresco va incondicional (una descarga fallida solo cuesta una
// consulta de más, no había notificación nueva que traer).
async function descargarReporte(numReporte) {
    await descargarArchivo(URL_API_DESCARGAR(numReporte), `reporte_${numReporte}.xlsx`, "Este reporte no tiene archivo disponible.");
    refrescarNotificaciones();
}
