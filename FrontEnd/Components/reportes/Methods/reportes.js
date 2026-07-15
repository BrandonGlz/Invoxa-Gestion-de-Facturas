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

async function peticionJson(url, opciones) {
    const respuesta = await fetch(url, opciones);
    const tipoContenido = respuesta.headers.get("content-type") || "";

    if (!tipoContenido.includes("application/json")) {
        throw new Error(`El servidor respondió con estado ${respuesta.status} y no devolvió JSON.`);
    }

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
        throw new Error(resultado.error || "Ocurrió un error inesperado en el servidor.");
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
        const respuesta = await fetch(URL_API_KPIS);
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
        const respuesta = await fetch(URL_API_REPORTES);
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
        const respuesta = await fetch(URL_API_PROVEEDORES);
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
            <td>${obtenerNombre(reporte)}</td>
            <td>${obtenerProveedores(reporte)}</td>
            <td>${formatearFecha(obtenerFecha(reporte))}</td>
            <td>${formatearMoneda(obtenerMontoTotal(reporte))}</td>
            <td>${obtenerFacturas(reporte)}</td>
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
        etiqueta.innerHTML = `<input type="checkbox" value="${numero}" checked> ${nombre}`;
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
            const respuesta = await fetch(URL_API_PROGRAMAR_SISTEMA);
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
        const respuesta = await fetch(`${URL_API_PROGRAMAR_PERSONAL}?num_usuario=${sesion.num}`);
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
        ? nombresProveedores.map(nombre => `<li>${nombre}</li>`).join("")
        : `<li>${(programacion.proveedores || []).length} proveedor(es)</li>`;

    return `
        <div class="invoxa-reportes-resumen-fila">
            <span class="invoxa-reportes-resumen-etiqueta">Frecuencia: <strong class="invoxa-reportes-resumen-inline">${nombreFrecuencia}</strong></span>
            <span class="invoxa-reportes-resumen-valor">${descripcionFrecuencia}</span>
        </div>
        <div class="invoxa-reportes-resumen-fila">
            <span class="invoxa-reportes-resumen-etiqueta">Hora de generación</span>
            <span class="invoxa-reportes-resumen-valor">${formatearHora12(programacion.hora)}</span>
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

        filaFrecuencia.classList.toggle("invoxa-reportes-oculto", !esDiariaSemanal);
        filaMensual.classList.toggle("invoxa-reportes-oculto", !esMensual);
        filaDia.classList.toggle("invoxa-reportes-oculto", !(esDiariaSemanal && selectFrecuencia.value === "semanal"));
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
    const cerrar = () => overlay.classList.remove("invoxa-modal-abierto");

    botonAbrir?.addEventListener("click", async () => {
        programacionActual = await obtenerProgramacionActiva(prefijo);

        if (programacionActual) {
            resumenTexto.innerHTML = formatearResumenProgramacion(programacionActual);
            resumen.classList.remove("invoxa-reportes-oculto");
            camposProgramacion.classList.add("invoxa-reportes-oculto");
        } else {
            resumen.classList.add("invoxa-reportes-oculto");
            camposProgramacion.classList.remove("invoxa-reportes-oculto");
        }

        overlay.classList.add("invoxa-modal-abierto");
    });

    document.getElementById(`${prefijo}EditarProgramacion`)?.addEventListener("click", () => {
        resumen.classList.add("invoxa-reportes-oculto");
        camposProgramacion.classList.remove("invoxa-reportes-oculto");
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
        alert("Selecciona un tipo de generación (Diaria o semanal / Mensual).");
        return;
    }

    const proveedores = obtenerProveedoresSeleccionados(prefijo).map(Number);
    if (proveedores.length === 0) {
        alert("Selecciona al menos un proveedor.");
        return;
    }

    const sesion = obtenerSesion();
    if (!sesion || !sesion.num) {
        alert("No se pudo identificar tu sesión. Vuelve a iniciar sesión e intenta de nuevo.");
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
        alert(error);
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

        alert(resultado.mensaje || "Reporte generado correctamente.");
        cerrar();
        cargarKpis();
        cargarReportes();
    } catch (error) {
        console.error("Error al generar el reporte:", error);
        alert("No se pudo generar el reporte: " + error.message);
    }
}

async function programarReporteRecurrente(prefijo, proveedores, sesion, selectFrecuencia, selectDia, cerrar) {
    const frecuencia = selectFrecuencia.value === "semanal" ? "semanal" : "diario";

    if (frecuencia === "semanal" && !selectDia.value) {
        alert("Selecciona el día de ejecución.");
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

        alert(resultado.mensaje || "Programación guardada correctamente.");
        cerrar();
    } catch (error) {
        console.error("Error al guardar la programación:", error);
        alert("No se pudo guardar la programación: " + error.message);
    }
}

// Formato

function formatearFecha(fecha) {
    if (!fecha) return "";
    return String(fecha).split("T")[0];
}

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

async function descargarReporte(numReporte) {
    try {
        const respuesta = await fetch(URL_API_DESCARGAR(numReporte));

        if (respuesta.status === 404) {
            const datos = await respuesta.json();
            alert(datos.error || "Este reporte no tiene archivo disponible.");
            return;
        }

        if (!respuesta.ok) {
            alert("No se pudo descargar el reporte. Error: " + respuesta.status);
            return;
        }

        const blob = await respuesta.blob();
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = `reporte_${numReporte}.xlsx`;
        enlace.click();
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error("Error al descargar el reporte:", error);
        alert("No se pudo descargar el reporte: " + error.message);
    }
}
