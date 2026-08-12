import { mostrarToast, mostrarConfirmacion } from "../../../Js/Alertas.js";
import { descargarArchivo } from "../../../Js/Descargas.js";
import { escaparHtml } from "../../../Js/Escapar.js";
import { formatearFechaTabla } from "../../../Js/Fechas.js";
import { mensajeErrorSeguro } from "../../../Js/Errores.js";
// El backend notifica autorizaciones, pagos y descargas; sin este refresco el
// badge de la campana esperaría hasta 45 s (el sondeo del header) para enterarse.
import { refrescarNotificaciones } from "../../header/Methods/header.js";

// Rutas base
const RUTA_ICONOS = "/Invoxa/FrontEnd/Api/content/facturas/";
const URL_API = "http://localhost:8000/api/facturas/";
const URL_API_INSERT = "http://localhost:8000/api/facturas/insert/";
const URL_API_UPDATE = "http://localhost:8000/api/facturas/autorizar/";
const URL_API_RECHAZAR = "http://localhost:8000/api/facturas/rechazar/";
const URL_API_PROVEEDORES = "http://localhost:8000/api/proveedores/";
const URL_API_CARGAR_XML = URL_API + "cargar-xml/";
const URL_API_CONCEPTO = URL_API + "conceptos/";
const URL_API_FACTURA_CONCEPTO = URL_API + "conceptos/asociar/";
const URL_API_DESCARGAR_XML = (num) => `http://localhost:8000/api/facturas/${num}/descargar-xml/`;
const URL_API_DESCARGAR_PDF = (num) => `http://localhost:8000/api/facturas/${num}/descargar-pdf/`;
const URL_API_DETALLE = (num) => `${URL_API}${num}/`;
const URL_API_PAGO = URL_API + "pago/";
const URL_API_DESCARGAR_COMPROBANTE = (num) => `http://localhost:8000/api/facturas/${num}/descargar-comprobante/`;
const URL_API_XML_PENDIENTES = URL_API + "xml-pendientes/";
const URL_API_DESCARGAR_XML_PENDIENTE = (num) => `${URL_API_XML_PENDIENTES}${num}/descargar/`;
const URL_API_DESCARTAR_XML_PENDIENTE = (num) => `${URL_API_XML_PENDIENTES}${num}/descartar/`;

// Ruta de login, la misma que usa Js/Main.js cuando no hay sesión activa.
const RUTA_LOGIN = "/Invoxa/FrontEnd/Components/login/login.html";

// Roles que pueden disparar cada acción sobre una factura. Solo controlan qué
// se pinta: la validación de verdad la hace el backend en cada endpoint.
const ROLES_AUTORIZAR = ['ADM', 'GGL', 'GDA'];
const ROLES_PAGAR = ['ADM', 'CPP'];
const ROLES_RECHAZAR = ['ADM', 'GGL'];
const ROLES_CARGAR_FACTURA = ['ADM', 'GGL', 'GDA'];

// Facturas que trae cada página de la API. El backend pagina por offset y el
// buscador/los filtros siguen trabajando en el cliente, sobre lo descargado.
const TAMANO_PAGINA = 50;

// Íconos usados en los botones de acción de cada fila.
// Agrupados en un solo objeto para no repetir RUTA_ICONOS una y otra vez.
const ICONOS = {
    autorizar: RUTA_ICONOS + "autorizar.png",
    comprobante: RUTA_ICONOS + "subir_comprobante_pago.png",
    ver: RUTA_ICONOS + "ver_factura.png",
    descargar: RUTA_ICONOS + "descargar_factura.png",
    cargarArchivo: RUTA_ICONOS + "cargar_archivo.png",
};

// Clase CSS del badge de color según el nombre del estado.
const BADGE_POR_ESTADO = {
    "Recibida": "invoxa-badge-recibida",
    "Autorizada": "invoxa-badge-autorizada",
    "Pendiente de pago": "invoxa-badge-pendiente",
    "Pagada": "invoxa-badge-pagado",
    "Rechazada": "invoxa-badge-rechazada",
    "Vencida": "invoxa-badge-vencida",
};

// Estado en memoria: la lista completa de facturas y proveedores que trae la API.
// Se guarda aquí para poder filtrar en el cliente sin volver a pedirle nada al servidor.
let facturasCompletas = [];
let proveedoresCompletos = [];

// Paginación: última página traída, si el servidor dice que quedan más, y una
// bandera para no disparar dos peticiones encimadas con doble clic.
let paginaFacturas = 0;
let hayMasFacturas = false;
let cargandoFacturas = false;

// Contexto del asistente de "subir comprobante de pago": qué factura lo
// disparó, de qué proveedor es, y el archivo ya seleccionado en el paso 1.
// diferenciaEstado: 'sin_diferencia' | 'pendiente' | 'confirmada' | 'rechazada'.
// diferenciaValor guarda el restante que se le confirmó al usuario, para volver a
// preguntar si sigue editando el monto.
let comprobanteContexto = { facturaOrigen: null, proveedor: null, archivo: null, diferenciaValor: null, diferenciaEstado: 'sin_diferencia' };

// Factura actualmente mostrada en el modal "Ver factura" (para el botón de
// descarga del comprobante, que no trae su propio ícono de fila).
let facturaVerActual = null;

// Sesión actual (para que el backend sepa quién disparó un movimiento sobre
// una factura y lo pueda registrar en el historial).
function obtenerSesion() {
    const bruto = sessionStorage.getItem('invoxa_session');
    if (!bruto) return null;
    try {
        return JSON.parse(bruto);
    } catch {
        return null;
    }
}

// Estado de los filtros avanzados del panel (botón de filtro).
// Se actualiza al presionar "Aplicar" y se combina con la búsqueda y el estado.
let filtrosAvanzados = {
    proveedor: "",
    usarEmision: false,
    usarLimite: false,
    fechaDesde: "",
    fechaHasta: "",
    montoMin: null,
    montoMax: null,
};

export function init() {
    pintarTabla([]);
    configurarEventos();
    cargarFacturas();
    cargarProveedores();
    cargarXmlPendientes();

    // Si se navegó aquí desde el sub-item "Pendientes de revisión" del
    // sidemenu, abre esa vista directo (ver sidemenu.js).
    if (sessionStorage.getItem("invoxa_facturas_vista_inicial") === "pendientes") {
        sessionStorage.removeItem("invoxa_facturas_vista_inicial");
        toggleVistaPendientesXml();
    }
}

// Llamadas a la API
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
            `El servidor respondió con estado ${respuesta.status} y no devolvió JSON. ` +
            `Verifica que la ruta ${url} exista en tus urls.py.`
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

// Trae una página de facturas. Con `reiniciar` (el caso normal: primera carga o
// recarga tras autorizar/pagar/registrar) descarta lo que había y pide la
// página 1; sin él, concatena la siguiente página a lo que ya está en memoria.
async function cargarFacturas({ reiniciar = true } = {}) {
    if (cargandoFacturas) return;
    cargandoFacturas = true;

    if (reiniciar) {
        facturasCompletas = [];
        paginaFacturas = 0;
        hayMasFacturas = false;
    }

    const pagina = paginaFacturas + 1;

    try {
        const respuesta = await fetch(
            `${URL_API}?pagina=${pagina}&tamano_pagina=${TAMANO_PAGINA}`,
            { credentials: 'include' },
        );

        if (!respuesta.ok) {
            throw new Error("La API respondió con error: " + respuesta.status);
        }

        const datos = await respuesta.json();
        const resultados = Array.isArray(datos?.resultados) ? datos.resultados : [];

        facturasCompletas = facturasCompletas.concat(resultados);
        paginaFacturas = pagina;
        hayMasFacturas = Boolean(datos?.hay_mas);
    } catch (error) {
        console.error("Error al cargar facturas:", error);
        hayMasFacturas = false;
    } finally {
        cargandoFacturas = false;
    }

    // Se repinta con aplicarFiltros y no con pintarTabla directo para que, al
    // traer una página nueva, sigan respetándose la búsqueda y los filtros que
    // el usuario ya tenga puestos.
    aplicarFiltros();
    actualizarBotonCargarMas();
}

function actualizarBotonCargarMas() {
    const boton = document.getElementById("btnCargarMasFacturas");
    if (!boton) return;

    boton.hidden = !hayMasFacturas;
    boton.disabled = cargandoFacturas;
    boton.textContent = cargandoFacturas ? "Cargando…" : "Cargar más facturas";
}

async function cargarMasFacturas() {
    const boton = document.getElementById("btnCargarMasFacturas");
    if (boton) {
        boton.disabled = true;
        boton.textContent = "Cargando…";
    }
    await cargarFacturas({ reiniciar: false });
}

async function cargarProveedores() {
    try {
        const respuesta = await fetch(URL_API_PROVEEDORES, { credentials: 'include' });

        if (!respuesta.ok) {
            throw new Error("La API de proveedores respondió con error: " + respuesta.status);
        }

        const datos = await respuesta.json();
        proveedoresCompletos = Array.isArray(datos) ? datos : [];
    } catch (error) {
        console.error("Error al cargar proveedores:", error);
        proveedoresCompletos = [];
    }

    pintarListaProveedores();
    pintarProveedoresFiltro();
}

async function enviarNuevaFactura() {
    const numProveedor = parseInt(document.getElementById("fProveedor").value);

    if (!numProveedor) {
        mostrarToast("Selecciona un proveedor.", "error");
        return;
    }

    const renglones = obtenerFilasConcepto().map(fila => ({
        descripcion: fila.descripcion.value.trim(),
        cantidad: parseInt(fila.cantidad.value),
        precioUnitario: parseFloat(fila.precio.value),
    }));

    // sp_insertar_factura ya no guarda precio_unitario/cantidad por separado
    // (ver database/sp.sql): los usa solo para calcular sub_total/iva/total del
    // encabezado. Con varios conceptos se le manda cantidad=1 y precio_unitario
    // = suma de (cantidad * precio_unitario) de todos los renglones, para que
    // ese total coincida con la suma real de las líneas insertadas después en
    // FACTURA_CONCEPTO.
    const subTotal = Math.round(
        renglones.reduce((suma, renglon) => suma + renglon.cantidad * renglon.precioUnitario, 0) * 100
    ) / 100;

    const datosFactura = {
        fecha_emision: document.getElementById("fFechaEmision").value,
        precio_unitario: subTotal,
        cantidad: 1,
        tasa_iva: parseFloat(document.getElementById("fTasaIva").value),
        limite_pago: document.getElementById("fLimitePago").value,
        estado: "REC", // toda factura nueva entra como "Recibida"
        proveedor: numProveedor,
        comprobante: null, // se asigna después, cuando se suba el comprobante de pago
        num_usuario: obtenerSesion()?.num ?? null,
    };

    try {
        const resultado = await peticionJson(URL_API_INSERT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datosFactura),
        });

        // Un concepto + su asociación por cada renglón capturado en el formulario.
        for (const renglon of renglones) {
            const concepto = await peticionJson(URL_API_CONCEPTO, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ descripcion: renglon.descripcion }),
            });

            await peticionJson(URL_API_FACTURA_CONCEPTO, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    factura: resultado.num,
                    concepto: concepto.num,
                    cantidad: renglon.cantidad,
                    precio_unitario: renglon.precioUnitario,
                }),
            });
        }

        console.log("Factura creada con número:", resultado.num);
        cerrarModalAgregarForm();
        document.getElementById("formAgregarFactura").reset();
        reiniciarFilasConcepto();
        calcularValoresFactura();
        cargarFacturas(); // recarga la tabla con la nueva factura
    } catch (error) {
        console.error("Error al crear factura:", error);
        mostrarToast("No se pudo crear la factura: " + error.message, "error");
    }
}

async function autorizarFactura(numFactura) {
    try {
        const resultado = await peticionJson(URL_API_UPDATE, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ num: numFactura, num_usuario: obtenerSesion()?.num ?? null }),
        });

        console.log("Factura autorizada:", resultado);
        cargarFacturas(); // recarga la tabla para que se vea el nuevo estado y los botones correctos
        refrescarNotificaciones();
    } catch (error) {
        console.error("Error al autorizar factura:", error);
        mostrarToast("No se pudo autorizar la factura: " + error.message, "error");
    }
}

// A diferencia de autorizar, rechazar sí pide confirmación: es la única acción
// del listado que deja la factura en un estado del que no se regresa.
async function rechazarFactura(numFactura) {
    const confirmado = await mostrarConfirmacion(
        "Esta acción no se puede deshacer. ¿Rechazar esta factura?",
        { titulo: "Rechazar factura" }
    );
    if (!confirmado) return;

    try {
        const resultado = await peticionJson(URL_API_RECHAZAR, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ num: numFactura, num_usuario: obtenerSesion()?.num ?? null }),
        });

        console.log("Factura rechazada:", resultado);
        cargarFacturas(); // recarga la tabla para que se vea el nuevo estado y los botones correctos
        refrescarNotificaciones();
    } catch (error) {
        console.error("Error al rechazar factura:", error);
        mostrarToast("No se pudo rechazar la factura: " + error.message, "error");
    }
}

// El backend deja una notificación de tipo DESCARGA por cada archivo servido.
// descargarArchivo() no distingue éxito de error (avisa por toast y no devuelve
// nada), así que el refresco va incondicional: si la descarga falló no había
// notificación nueva y solo se gasta una consulta de más.
async function descargarXml(numFactura) {
    await descargarArchivo(URL_API_DESCARGAR_XML(numFactura), `factura_${numFactura}.xml`, "Esta factura no tiene XML disponible.");
    refrescarNotificaciones();
}

async function descargarPdf(numFactura) {
    await descargarArchivo(URL_API_DESCARGAR_PDF(numFactura), `factura_${numFactura}.pdf`, "Esta factura no tiene PDF disponible.");
    refrescarNotificaciones();
}

// Botón de descargar de la fila: a diferencia del modal "ver factura" (donde
// cada chip descarga un solo archivo puntual), este botón descarga todo lo
// que la factura tenga cargado (XML y/o PDF), consultando primero el detalle
// para saber cuáles existen sin lanzar descargas de archivos inexistentes.
async function descargarArchivosFactura(numFactura) {
    let detalle;
    try {
        detalle = await peticionJson(URL_API_DETALLE(numFactura));
    } catch (error) {
        console.error("Error al consultar los archivos de la factura:", error);
        mostrarToast("No se pudo consultar los archivos de la factura: " + error.message, 'error');
        return;
    }

    if (!detalle.tiene_xml && !detalle.tiene_pdf) {
        mostrarToast("Esta factura no tiene XML ni PDF disponibles para descargar.", 'error');
        return;
    }

    if (detalle.tiene_xml) await descargarXml(numFactura);
    if (detalle.tiene_pdf) await descargarPdf(numFactura);
}

async function cargarXmlPendientes() {
    try {
        const respuesta = await fetch(URL_API_XML_PENDIENTES, { credentials: 'include' });

        if (!respuesta.ok) {
            throw new Error("La API respondió con error: " + respuesta.status);
        }

        const datos = await respuesta.json();
        pintarTablaPendientes(Array.isArray(datos) ? datos : []);
    } catch (error) {
        console.error("Error al cargar XML pendientes:", error);
        pintarTablaPendientes([]);
    }
}

function pintarTablaPendientes(lista) {
    const badge = document.getElementById("badgePendientesXml");
    if (badge) {
        badge.hidden = lista.length === 0;
        badge.textContent = lista.length;
    }

    const cuerpo = document.getElementById("pendientesXmlBody");
    if (!cuerpo) return;
    cuerpo.innerHTML = "";

    if (lista.length === 0) {
        cuerpo.innerHTML = `
            <tr>
                <td colspan="5" style="text-align:center; padding:30px; color:#8a8f9b;">
                    No hay facturas pendientes de revisión.
                </td>
            </tr>
        `;
        return;
    }

    lista.forEach(pendiente => {
        const fila = document.createElement("tr");
        fila.innerHTML = `
            <td>${escaparHtml(pendiente.remitente)}</td>
            <td>${escaparHtml(pendiente.asunto)}</td>
            <td>${formatearFechaTabla(pendiente.fecha_recepcion)}</td>
            <td>${escaparHtml(pendiente.motivo_error)}</td>
            <td>
                <div class="invoxa-acciones-celda">
                    <button class="invoxa-btn-accion invoxa-btn-secondary" data-accion="descargar-pendiente" data-num="${pendiente.num}">
                        <img src="${ICONOS.descargar}" alt="descargar">
                    </button>
                    <button class="invoxa-btn-accion invoxa-btn-rechazar" data-accion="descartar-pendiente" data-num="${pendiente.num}" aria-label="Descartar">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                        </svg>
                    </button>
                </div>
            </td>
        `;
        cuerpo.appendChild(fila);
    });
}

async function descargarXmlPendiente(num) {
    await descargarArchivo(URL_API_DESCARGAR_XML_PENDIENTE(num), `pendiente_${num}.xml`, "No se pudo descargar el XML.");
    refrescarNotificaciones();
}

async function descartarXmlPendiente(num) {
    const confirmado = await mostrarConfirmacion(
        "Esta acción no se puede deshacer. ¿Descartar esta factura pendiente de revisión?",
        { titulo: "Descartar factura pendiente" }
    );
    if (!confirmado) return;

    try {
        const respuesta = await fetch(URL_API_DESCARTAR_XML_PENDIENTE(num), { method: "PATCH", credentials: 'include' });

        if (!respuesta.ok) {
            // Esta llamada no pasa por peticionJson, así que filtra el mensaje
            // del backend aquí mismo.
            const datos = await respuesta.json().catch(() => ({}));
            mostrarToast(
                mensajeErrorSeguro(respuesta.status, datos.error) || "No se pudo descartar el pendiente.",
                'error'
            );
            return;
        }

        mostrarToast("Factura pendiente descartada.", 'exito');
        cargarXmlPendientes();
    } catch (error) {
        console.error("Error al descartar XML pendiente:", error);
        mostrarToast("No se pudo descartar el pendiente: " + error.message, 'error');
    }
}

function toggleVistaPendientesXml() {
    const cardFacturas = document.getElementById("cardFacturas");
    const cardPendientes = document.getElementById("cardPendientesXml");
    if (!cardFacturas || !cardPendientes) return;

    const mostrandoPendientes = !cardPendientes.hidden;
    cardPendientes.hidden = mostrandoPendientes;
    cardFacturas.hidden = !mostrandoPendientes;

    if (!mostrandoPendientes) {
        cargarXmlPendientes();
    }
}

// Pintado de la tabla
function pintarListaProveedores() {
    const select = document.getElementById("fProveedor");

    select.innerHTML = `<option value="" disabled selected>Selecciona un proveedor</option>`;

    proveedoresCompletos.forEach(proveedor => {
        const opcion = document.createElement("option");
        opcion.value = proveedor.numero_proveedor;
        opcion.textContent = proveedor.nombre_proveedor;
        select.appendChild(opcion);
    });
}

// Llena el select de proveedores del panel de filtros.
// El valor es el nombre porque así lo devuelve la API en cada factura (obtenerNombreProveedor).
function pintarProveedoresFiltro() {
    const select = document.getElementById("filtroProveedor");
    if (!select) return;

    select.replaceChildren();

    const opcionDefecto = document.createElement("option");
    opcionDefecto.value = "";
    opcionDefecto.textContent = "Selecciona un proveedor";
    select.appendChild(opcionDefecto);

    proveedoresCompletos.forEach(proveedor => {
        const opcion = document.createElement("option");
        opcion.value = proveedor.nombre_proveedor;
        opcion.textContent = proveedor.nombre_proveedor;
        select.appendChild(opcion);
    });
}

function pintarTabla(lista) {
    const cuerpo = document.getElementById("facturasBody");
    cuerpo.innerHTML = "";

    if (!lista || lista.length === 0) {
        cuerpo.innerHTML = `
            <tr>
                <td colspan="7" style="text-align:center; padding:30px; color:#8a8f9b;">
                    No se encontraron facturas.
                </td>
            </tr>
        `;
        return;
    }

    lista.forEach(factura => {
        const fila = document.createElement("tr");

        fila.innerHTML = `
            <td>${escaparHtml(obtenerCodigo(factura))}</td>
            <td>${escaparHtml(obtenerNombreProveedor(factura))}</td>
            <td>${formatearFechaTabla(obtenerFechaEmision(factura))}</td>
            <td>$${Number(obtenerTotal(factura)).toFixed(2)}</td>
            <td>${formatearFechaTabla(obtenerLimitePago(factura))}</td>
            <td>${obtenerBadgeEstado(obtenerEstado(factura))}</td>
            <td>
                <div class="invoxa-acciones-celda">
                    ${obtenerBotonesAccion(factura)}
                </div>
            </td>
        `;

        cuerpo.appendChild(fila);
    });
}

// Helpers de acceso a campos

function obtenerCampo(objeto, ...claves) {
    for (const clave of claves) {
        if (objeto[clave] !== undefined && objeto[clave] !== null) {
            return objeto[clave];
        }
    }
    return "";
}

function obtenerCodigo(factura) {
    return obtenerCampo(factura, "factura", "codigo", "num");
}

function obtenerFechaEmision(factura) {
    return obtenerCampo(factura, "Fecha de emisión", "fecha_emision");
}

function obtenerLimitePago(factura) {
    return obtenerCampo(factura, "Limite de pago", "limite_pago");
}

function obtenerTotal(factura) {
    return obtenerCampo(factura, "Monto a pagar", "total") || 0;
}

function obtenerEstado(factura) {
    return obtenerCampo(factura, "estado");
}

function obtenerNombreProveedor(factura) {
    return obtenerCampo(factura, "proveedor");
}

function obtenerBadgeEstado(descripcionEstado) {
    const clase = BADGE_POR_ESTADO[descripcionEstado] || "";
    return `<span class="invoxa-badge-estado ${clase}">${escaparHtml(descripcionEstado)}</span>`;
}

function obtenerBotonesAccion(factura) {
    const estado = obtenerEstado(factura);
    const codigo = obtenerCodigo(factura);
    const rol = obtenerSesion()?.rol_codigo;
    let botonPrincipal = "";

    // La acción principal depende del estado de la factura Y del rol: quien no
    // puede autorizar o pagar tampoco ve el botón (el backend igual lo rechaza).
    if (estado === "Recibida" && ROLES_AUTORIZAR.includes(rol)) {
        botonPrincipal = crearBoton(ICONOS.autorizar, "autorizar", codigo, false, "invoxa-btn-primario");
    } else if (estado === "Autorizada" && ROLES_PAGAR.includes(rol)) {
        botonPrincipal = crearBoton(ICONOS.comprobante, "subir-comprobante", codigo, false, "invoxa-btn-primario");
    }

    // Rechazar solo se ofrece durante la revisión inicial ("Recibida"): una vez
    // autorizada, el flujo normal ya no da marcha atrás desde la UI. El backend
    // sigue aceptando el rechazo de una "Autorizada" (solo bloquea "Pagada")
    // a propósito, por si hiciera falta por otra vía. Va con SVG inline (como
    // el descarte de pendientes) porque crearBoton solo sabe renderizar <img>.
    const botonRechazar = estado === "Recibida" && ROLES_RECHAZAR.includes(rol)
        ? `
            <button class="invoxa-btn-accion invoxa-btn-rechazar" data-accion="rechazar" data-codigo="${codigo}" aria-label="Rechazar">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                </svg>
            </button>
        `
        : "";

    const botonVer = crearBoton(ICONOS.ver, "ver", codigo, false, "invoxa-btn-secundario");
    const botonDescargar = crearBoton(ICONOS.descargar, "descargar", codigo, false, "invoxa-btn-secundario");

    return botonPrincipal + botonRechazar + botonVer + botonDescargar;
}

function crearBoton(rutaIcono, accion, codigoFactura, deshabilitado = false, claseVariante = "") {
    const disabledAttr = deshabilitado ? "disabled" : "";
    const claseExtra = deshabilitado ? "deshabilitado" : "";

    return `
        <button class="invoxa-btn-accion ${claseVariante} ${claseExtra}" data-accion="${accion}" data-codigo="${codigoFactura}" ${disabledAttr}>
            <img src="${rutaIcono}" alt="${accion}">
        </button>
    `;
}

// Eventos

function obtenerElemento(id) {
    const el = document.getElementById(id);
    if (!el) {
        console.warn(`No se encontró el elemento con id "${id}". Revisa el HTML.`);
    }
    return el;
}

function configurarEventos() {
    obtenerElemento("inputBusqueda")?.addEventListener("input", aplicarFiltros);
    obtenerElemento("selectEstados")?.addEventListener("change", aplicarFiltros);
    obtenerElemento("btnCargarMasFacturas")?.addEventListener("click", cargarMasFacturas);

    obtenerElemento("facturasBody")?.addEventListener("click", (e) => {
        const boton = e.target.closest(".invoxa-btn-accion");
        if (!boton || boton.disabled) return;

        const accion = boton.dataset.accion;
        const codigo = boton.dataset.codigo;

        if (accion === "autorizar") {
            autorizarFactura(codigo);
        } else if (accion === "rechazar") {
            rechazarFactura(codigo);
        } else if (accion === "descargar") {
            descargarArchivosFactura(codigo);
        } else if (accion === "ver") {
            abrirModalVerFactura(codigo);
        } else if (accion === "subir-comprobante") {
            abrirModalComprobante(codigo);
        } else {
            console.log("Acción:", accion, "Factura:", codigo);
        }
    });

    // Cargar factura (XML o manual) no aplica para cuentas por pagar.
    const btnAgregar = obtenerElemento("btnAgregar");
    if (btnAgregar) {
        btnAgregar.hidden = !ROLES_CARGAR_FACTURA.includes(obtenerSesion()?.rol_codigo);
        btnAgregar.addEventListener("click", abrirModalCargarFactura);
    }

    // El botón vive dentro del modal de cargar archivo: cierra ese modal antes
    // de abrir el del formulario manual para no dejar dos overlays abiertos.
    obtenerElemento("btnAgregarForm")?.addEventListener("click", () => {
        cerrarModalCargarFactura();
        abrirModalAgregarForm();
    });

    obtenerElemento("pendientesXmlBody")?.addEventListener("click", (e) => {
        const boton = e.target.closest(".invoxa-btn-accion");
        if (!boton) return;

        const accion = boton.dataset.accion;
        const num = boton.dataset.num;

        if (accion === "descargar-pendiente") {
            descargarXmlPendiente(num);
        } else if (accion === "descartar-pendiente") {
            descartarXmlPendiente(num);
        }
    });

    // Panel de filtros
    obtenerElemento("btnFiltro")?.addEventListener("click", (e) => {
        e.stopPropagation();
        togglePanelFiltro();
    });
    obtenerElemento("btnAplicarFiltro")?.addEventListener("click", aplicarFiltrosAvanzados);
    obtenerElemento("btnLimpiarFiltro")?.addEventListener("click", limpiarFiltrosAvanzados);

    // Cerrar el panel al hacer click fuera de él
    document.addEventListener("click", (e) => {
        const panel = document.getElementById("filtroPanel");
        if (!panel || !panel.classList.contains("invoxa-filtro-abierto")) return;
        if (!e.target.closest(".invoxa-filtro-wrapper")) cerrarPanelFiltro();
    });

    configurarModalCargarFactura();
    configurarModalAgregarForm();
    configurarModalVerFactura();
    configurarModalComprobante();
}

// Modal: ver detalle de una factura

// Formatea un número como moneda con separador de miles: 12450 -> "$12,450.00"
function formatearMoneda(valor) {
    return "$" + Number(valor || 0).toLocaleString("es-MX", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

// Pinta los renglones de conceptos de la factura en la tabla del modal de detalle.
// Recibe la lista de conceptos que devuelve el endpoint de detalle
// (GET /api/facturas/<num>/), cada uno con cantidad/descripcion/precioUnitario/importe.
function pintarConceptos(conceptos) {
    const cuerpo = document.getElementById("detConceptosBody");
    cuerpo.replaceChildren();

    conceptos.forEach(concepto => {
        const fila = document.createElement("tr");

        const agregarCelda = (texto, esNumero = false) => {
            const celda = document.createElement("td");
            if (esNumero) celda.className = "invoxa-det-col-num";
            celda.textContent = texto;
            fila.appendChild(celda);
        };

        agregarCelda(concepto.cantidad);
        agregarCelda(concepto.descripcion);
        agregarCelda(formatearMoneda(concepto.precioUnitario), true);
        agregarCelda(formatearMoneda(concepto.importe), true);

        cuerpo.appendChild(fila);
    });
}

async function abrirModalVerFactura(codigo) {
    let detalle;
    try {
        detalle = await peticionJson(URL_API_DETALLE(codigo));
    } catch (error) {
        console.error("Error al cargar el detalle de la factura:", error);
        mostrarToast("No se pudo cargar el detalle de la factura: " + error.message, "error");
        return;
    }

    // Emisor: datos reales del proveedor. El correo puede venir vacío
    // (un proveedor puede no tener contacto registrado).
    document.getElementById("detEmisorNombre").textContent = detalle.emisor_nombre || "—";
    document.getElementById("detEmisorRfc").textContent = detalle.emisor_rfc ? "RFC: " + detalle.emisor_rfc : "";
    document.getElementById("detEmisorCorreo").textContent = detalle.emisor_correo || "";

    // Receptor: siempre es Invoxa (datos de CONFIGURACION_SISTEMA).
    document.getElementById("detReceptorNombre").textContent = detalle.receptor_nombre || "—";
    document.getElementById("detReceptorRfc").textContent = detalle.receptor_rfc ? "RFC: " + detalle.receptor_rfc : "";
    document.getElementById("detReceptorCorreo").textContent = detalle.receptor_correo || "";

    // Montos reales de la factura (tabla FACTURA).
    document.getElementById("detTotal").textContent = formatearMoneda(detalle.total);
    document.getElementById("detSubtotal").textContent = formatearMoneda(detalle.sub_total);
    document.getElementById("detIva").textContent = formatearMoneda(detalle.iva);

    pintarConceptos((detalle.conceptos || []).map(concepto => ({
        cantidad: concepto.cantidad,
        descripcion: concepto.descripcion,
        precioUnitario: concepto.precio_unitario,
        importe: concepto.importe,
    })));

    // Archivos: cada uno se muestra solo si la factura realmente lo tiene.
    document.getElementById("detArchivoPdf").style.display = detalle.tiene_pdf ? "" : "none";
    document.getElementById("detArchivoXml").style.display = detalle.tiene_xml ? "" : "none";
    document.getElementById("detArchivoComprobante").style.display = detalle.tiene_comprobante ? "" : "none";
    document.getElementById("detArchivosVacio").hidden =
        detalle.tiene_pdf || detalle.tiene_xml || detalle.tiene_comprobante;

    // Datos del pago: quién cargó el comprobante (nombre de persona, nunca el
    // usuario de login) y la justificación si el monto no cuadró.
    const tienePagoInfo = !!detalle.tiene_comprobante && !!detalle.pago_usuario_nombre;
    document.getElementById("detPagoInfo").classList.toggle("invoxa-oculto", !tienePagoInfo);
    if (tienePagoInfo) {
        document.getElementById("detPagoUsuario").textContent = detalle.pago_usuario_nombre;
        const tieneJustificacion = !!detalle.pago_justificacion;
        document.getElementById("detPagoJustificacionBloque").classList.toggle("invoxa-oculto", !tieneJustificacion);
        document.getElementById("detPagoJustificacion").textContent = detalle.pago_justificacion || "";
    }

    facturaVerActual = codigo;
    document.getElementById("modalVerFactura").classList.add("invoxa-modal-abierto");
}

function cerrarModalVerFactura() {
    document.getElementById("modalVerFactura").classList.remove("invoxa-modal-abierto");
}

function configurarModalVerFactura() {
    const overlay = document.getElementById("modalVerFactura");

    document.getElementById("btnCerrarModalVer").addEventListener("click", cerrarModalVerFactura);
    document.getElementById("btnRegresarVer").addEventListener("click", cerrarModalVerFactura);
    document.getElementById("detArchivoPdf").addEventListener("click", () => {
        if (facturaVerActual) descargarPdf(facturaVerActual);
    });
    document.getElementById("detArchivoXml").addEventListener("click", () => {
        if (facturaVerActual) descargarXml(facturaVerActual);
    });
    document.getElementById("detArchivoComprobante").addEventListener("click", () => {
        if (facturaVerActual) descargarComprobante(facturaVerActual);
    });

    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cerrarModalVerFactura();
    });
}

// Modal: cargar factura por archivo (XML/PDF)

function abrirModalCargarFactura() {
    document.getElementById("modalCargarFactura").classList.add("invoxa-modal-abierto");
}

function cerrarModalCargarFactura() {
    document.getElementById("modalCargarFactura").classList.remove("invoxa-modal-abierto");
}

function configurarModalCargarFactura() {
    const overlay = document.getElementById("modalCargarFactura");
    const dropzone = document.getElementById("dropzoneArchivo");
    const inputArchivo = document.getElementById("inputArchivo");

    document.getElementById("iconoCargarArchivo").src = ICONOS.cargarArchivo;

    document.getElementById("btnCerrarModal").addEventListener("click", cerrarModalCargarFactura);

    // Cerrar al hacer click fuera de la tarjeta (en el fondo oscuro)
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cerrarModalCargarFactura();
    });

    dropzone.addEventListener("click", () => inputArchivo.click());
    inputArchivo.addEventListener("change", (e) => manejarArchivosSeleccionados(e.target.files));

    ["dragenter", "dragover"].forEach(evento => {
        dropzone.addEventListener(evento, (e) => {
            e.preventDefault();
            dropzone.classList.add("invoxa-dropzone-activo");
        });
    });

    ["dragleave", "drop"].forEach(evento => {
        dropzone.addEventListener(evento, (e) => {
            e.preventDefault();
            dropzone.classList.remove("invoxa-dropzone-activo");
        });
    });

    dropzone.addEventListener("drop", (e) => {
        manejarArchivosSeleccionados(e.dataTransfer.files);
    });
}

async function manejarArchivosSeleccionados(archivos) {
    if (!archivos || archivos.length === 0) return;

    // Solo el primer archivo, consistente con el backend (ignora el resto).
    const archivo = archivos[0];

    const formData = new FormData();
    formData.append("archivo", archivo);
    formData.append("num_usuario", obtenerSesion()?.num ?? "");

    try {
        // peticionJson reusa el patrón de fetch del resto del componente:
        // en 201 devuelve el resultado; en 400/500 lanza Error con el mensaje del backend.
        const resultado = await peticionJson(URL_API_CARGAR_XML, {
            method: "POST",
            body: formData, // sin Content-Type: el navegador pone el boundary de multipart
        });

        // Éxito (201): mostrar mensaje y las advertencias que devuelva el backend.
        let mensaje = resultado.mensaje || "Factura cargada correctamente.";
        if (Array.isArray(resultado.advertencias) && resultado.advertencias.length > 0) {
            mensaje += "\n\nAdvertencias:\n- " + resultado.advertencias.join("\n- ");
        }
        mostrarToast(mensaje, "exito");

        cerrarModalCargarFactura();
        cargarFacturas(); // refresca la tabla para que aparezca la nueva factura sin recargar
    } catch (error) {
        // 400: mensaje de validación del backend (proveedor no registrado, no-XML,
        // malformado, RFC receptor incorrecto). 500/red: error inesperado.
        // No se oculta el mensaje: es lo que le dice al usuario por qué se rechazó.
        console.error("Error al cargar factura por XML:", error);
        mostrarToast("No se pudo cargar la factura: " + error.message, "error");
    } finally {
        // Limpia el input para poder volver a seleccionar el mismo archivo.
        const input = document.getElementById("inputArchivo");
        if (input) input.value = "";
    }
}

//agregar factura campo por campo

function abrirModalAgregarForm() {
    reiniciarFilasConcepto();
    document.getElementById("modalAgregarForm").classList.add("invoxa-modal-abierto");
    calcularValoresFactura();
}

function cerrarModalAgregarForm() {
    document.getElementById("modalAgregarForm").classList.remove("invoxa-modal-abierto");
}

// Construye un renglón de concepto (descripción/cantidad/precio unitario +
// botón de quitar) con createElement/textContent, mismo criterio que
// pintarFacturasComprobante y pintarConceptos en este mismo módulo.
function crearFilaConcepto() {
    const fila = document.createElement("div");
    fila.className = "invoxa-concepto-fila";

    const crearCampo = (claseCampo, etiqueta, inputConfig) => {
        const campo = document.createElement("label");
        campo.className = `invoxa-campo ${claseCampo}`;

        const span = document.createElement("span");
        span.textContent = etiqueta;

        const input = document.createElement("input");
        Object.assign(input, inputConfig);
        input.required = true;

        campo.appendChild(span);
        campo.appendChild(input);
        return campo;
    };

    const campoDescripcion = crearCampo("invoxa-concepto-descripcion", "Descripción", {
        type: "text",
        className: "invoxa-concepto-input-descripcion",
        maxLength: 50,
    });

    const campoCantidad = crearCampo("invoxa-concepto-cantidad", "Cantidad", {
        type: "number",
        className: "invoxa-concepto-input-cantidad",
        step: "1",
        min: "1",
    });

    const campoPrecio = crearCampo("invoxa-concepto-precio", "Precio unitario", {
        type: "number",
        className: "invoxa-concepto-input-precio",
        step: "0.01",
        min: "0",
    });

    const btnQuitar = document.createElement("button");
    btnQuitar.type = "button";
    btnQuitar.className = "invoxa-concepto-quitar";
    btnQuitar.setAttribute("aria-label", "Quitar concepto");
    btnQuitar.textContent = "×";

    fila.appendChild(campoDescripcion);
    fila.appendChild(campoCantidad);
    fila.appendChild(campoPrecio);
    fila.appendChild(btnQuitar);

    return fila;
}

// Lee los renglones de concepto actualmente en el formulario: un objeto por
// fila con sus tres inputs, para que calcularValoresFactura/enviarNuevaFactura
// no dupliquen la misma consulta al DOM.
function obtenerFilasConcepto() {
    return Array.from(document.querySelectorAll("#conceptosFilas .invoxa-concepto-fila")).map(fila => ({
        descripcion: fila.querySelector(".invoxa-concepto-input-descripcion"),
        cantidad: fila.querySelector(".invoxa-concepto-input-cantidad"),
        precio: fila.querySelector(".invoxa-concepto-input-precio"),
    }));
}

function agregarFilaConcepto() {
    document.getElementById("conceptosFilas").appendChild(crearFilaConcepto());
    actualizarBotonQuitarConcepto();
    calcularValoresFactura();
}

// Siempre debe quedar al menos un renglón, así que el botón de quitar de la
// última fila viene deshabilitado (ver actualizarBotonQuitarConcepto) y este
// método nunca debería recibir esa fila, pero se valida de todos modos.
function quitarFilaConcepto(fila) {
    const contenedor = document.getElementById("conceptosFilas");
    if (contenedor.children.length <= 1) return;

    fila.remove();
    actualizarBotonQuitarConcepto();
    calcularValoresFactura();
}

// Deshabilita el botón de quitar cuando solo queda un renglón.
function actualizarBotonQuitarConcepto() {
    const filas = document.querySelectorAll("#conceptosFilas .invoxa-concepto-fila");
    const soloUna = filas.length <= 1;
    filas.forEach(fila => {
        fila.querySelector(".invoxa-concepto-quitar").disabled = soloUna;
    });
}

// Vuelve la lista de conceptos a un solo renglón vacío: al abrir el modal
// desde cero y después de guardar una factura con éxito, para no arrastrar
// renglones de una captura anterior.
function reiniciarFilasConcepto() {
    document.getElementById("conceptosFilas").replaceChildren(crearFilaConcepto());
    actualizarBotonQuitarConcepto();
}

function configurarModalAgregarForm() {
    const overlay = document.getElementById("modalAgregarForm");
    const form = document.getElementById("formAgregarFactura");
    const filasContenedor = document.getElementById("conceptosFilas");

    document.getElementById("btnCerrarModalForm").addEventListener("click", cerrarModalAgregarForm);
    document.getElementById("btnCancelarForm").addEventListener("click", cerrarModalAgregarForm);

    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cerrarModalAgregarForm();
    });

    document.getElementById("btnAgregarConcepto").addEventListener("click", agregarFilaConcepto);

    // Delegación de eventos sobre el contenedor: cubre tanto el renglón
    // precargado como los que se agreguen después con "+ Agregar concepto".
    filasContenedor.addEventListener("input", (e) => {
        if (e.target.matches(".invoxa-concepto-input-cantidad, .invoxa-concepto-input-precio")) {
            calcularValoresFactura();
        }
    });

    filasContenedor.addEventListener("click", (e) => {
        const boton = e.target.closest(".invoxa-concepto-quitar");
        if (boton) quitarFilaConcepto(boton.closest(".invoxa-concepto-fila"));
    });

    // Recalcular en vivo cuando cambia la tasa de IVA (único campo del monto
    // que sigue siendo a nivel de formulario, no por renglón).
    document.getElementById("fTasaIva").addEventListener("input", calcularValoresFactura);

    form.addEventListener("submit", (e) => {
        e.preventDefault();
        enviarNuevaFactura();
    });
}

function calcularValoresFactura() {
    const tasaIva = parseFloat(document.getElementById("fTasaIva").value) || 0;

    const subTotal = obtenerFilasConcepto().reduce((suma, fila) => {
        const cantidad = parseFloat(fila.cantidad.value) || 0;
        const precioUnitario = parseFloat(fila.precio.value) || 0;
        return suma + cantidad * precioUnitario;
    }, 0);

    const iva = subTotal * tasaIva;
    const total = subTotal + iva;

    document.getElementById("calcSubTotal").textContent = "$" + subTotal.toFixed(2);
    document.getElementById("calcIva").textContent = "$" + iva.toFixed(2);
    document.getElementById("calcTotal").textContent = "$" + total.toFixed(2);
}

// Búsqueda y filtros
function aplicarFiltros() {
    const texto = document.getElementById("inputBusqueda").value.toLowerCase();
    const estadoSeleccionado = document.getElementById("selectEstados").value;

    const filtradas = facturasCompletas.filter(factura => {
        const coincideTexto =
            String(obtenerCodigo(factura)).toLowerCase().includes(texto) ||
            obtenerNombreProveedor(factura).toLowerCase().includes(texto);

        const coincideEstado = estadoSeleccionado === "" || obtenerEstado(factura) === estadoSeleccionado;

        const coincideProveedor =
            filtrosAvanzados.proveedor === "" ||
            obtenerNombreProveedor(factura) === filtrosAvanzados.proveedor;

        const coincideFecha = coincideRangoFecha(factura);

        const total = Number(obtenerTotal(factura)) || 0;
        const coincideMontoMin = filtrosAvanzados.montoMin === null || total >= filtrosAvanzados.montoMin;
        const coincideMontoMax = filtrosAvanzados.montoMax === null || total <= filtrosAvanzados.montoMax;

        return coincideTexto && coincideEstado && coincideProveedor &&
               coincideFecha && coincideMontoMin && coincideMontoMax;
    });

    pintarTabla(filtradas);
}

// Revisa si una factura entra en el rango de fechas del panel.
// Solo aplica sobre los campos de fecha que estén marcados con checkbox;
// si ninguno está marcado o no hay rango, no filtra por fecha.
function coincideRangoFecha(factura) {
    const { usarEmision, usarLimite, fechaDesde, fechaHasta } = filtrosAvanzados;

    if (!usarEmision && !usarLimite) return true;
    if (!fechaDesde && !fechaHasta) return true;

    const fechas = [];
    if (usarEmision) fechas.push(formatearFechaTabla(obtenerFechaEmision(factura)));
    if (usarLimite) fechas.push(formatearFechaTabla(obtenerLimitePago(factura)));

    return fechas.some(fecha => dentroDeRango(fecha, fechaDesde, fechaHasta));
}

// Compara fechas en formato "YYYY-MM-DD", donde la comparación de strings ya respeta el orden cronológico.
function dentroDeRango(fecha, desde, hasta) {
    if (!fecha) return false;
    if (desde && fecha < desde) return false;
    if (hasta && fecha > hasta) return false;
    return true;
}

// Panel de filtros: abrir/cerrar, aplicar y limpiar.
function togglePanelFiltro() {
    document.getElementById("filtroPanel").classList.toggle("invoxa-filtro-abierto");
}

function cerrarPanelFiltro() {
    document.getElementById("filtroPanel").classList.remove("invoxa-filtro-abierto");
}

function aplicarFiltrosAvanzados() {
    const min = parseFloat(document.getElementById("filtroMontoMin").value);
    const max = parseFloat(document.getElementById("filtroMontoMax").value);

    filtrosAvanzados = {
        proveedor: document.getElementById("filtroProveedor").value,
        usarEmision: document.getElementById("filtroChkEmision").checked,
        usarLimite: document.getElementById("filtroChkLimite").checked,
        fechaDesde: document.getElementById("filtroFechaDesde").value,
        fechaHasta: document.getElementById("filtroFechaHasta").value,
        montoMin: Number.isNaN(min) ? null : min,
        montoMax: Number.isNaN(max) ? null : max,
    };

    aplicarFiltros();
    cerrarPanelFiltro();
}

function limpiarFiltrosAvanzados() {
    document.getElementById("filtroProveedor").value = "";
    document.getElementById("filtroChkEmision").checked = false;
    document.getElementById("filtroChkLimite").checked = false;
    document.getElementById("filtroFechaDesde").value = "";
    document.getElementById("filtroFechaHasta").value = "";
    document.getElementById("filtroMontoMin").value = "";
    document.getElementById("filtroMontoMax").value = "";

    filtrosAvanzados = {
        proveedor: "",
        usarEmision: false,
        usarLimite: false,
        fechaDesde: "",
        fechaHasta: "",
        montoMin: null,
        montoMax: null,
    };

    aplicarFiltros();
}

// Modal: subir comprobante de pago (asistente de 2 pasos)

function abrirModalComprobante(codigoFactura) {
    const factura = facturasCompletas.find(f => String(obtenerCodigo(f)) === String(codigoFactura));
    if (!factura) return;

    comprobanteContexto = {
        facturaOrigen: codigoFactura,
        proveedor: obtenerNombreProveedor(factura),
        archivo: null,
        diferenciaValor: null,
        diferenciaEstado: 'sin_diferencia',
    };

    document.getElementById("pasoComprobante1").hidden = false;
    document.getElementById("pasoComprobante2").hidden = true;
    document.getElementById("inputComprobante").value = "";
    document.getElementById("modalComprobante").classList.add("invoxa-modal-abierto");
}

function cerrarModalComprobante() {
    document.getElementById("modalComprobante").classList.remove("invoxa-modal-abierto");
}

function configurarModalComprobante() {
    const overlay = document.getElementById("modalComprobante");
    const dropzone = document.getElementById("dropzoneComprobante");
    const inputArchivo = document.getElementById("inputComprobante");

    document.getElementById("iconoCargarComprobante").src = ICONOS.cargarArchivo;

    document.getElementById("btnCerrarModalComprobante").addEventListener("click", cerrarModalComprobante);
    document.getElementById("btnCancelarComprobante").addEventListener("click", cerrarModalComprobante);

    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cerrarModalComprobante();
    });

    dropzone.addEventListener("click", () => inputArchivo.click());
    inputArchivo.addEventListener("change", (e) => manejarArchivoComprobante(e.target.files));

    ["dragenter", "dragover"].forEach(evento => {
        dropzone.addEventListener(evento, (e) => {
            e.preventDefault();
            dropzone.classList.add("invoxa-dropzone-activo");
        });
    });

    ["dragleave", "drop"].forEach(evento => {
        dropzone.addEventListener(evento, (e) => {
            e.preventDefault();
            dropzone.classList.remove("invoxa-dropzone-activo");
        });
    });

    dropzone.addEventListener("drop", (e) => {
        manejarArchivoComprobante(e.dataTransfer.files);
    });

    ["cpFecha", "cpMonto", "cpCuenta", "cpJustificacion"].forEach(id => {
        document.getElementById(id).addEventListener("input", recalcularResumenComprobante);
    });

    // La alerta de diferencia se evalúa hasta que "Monto pagado" pierde el foco,
    // no en cada tecla (ver recalcularResumenComprobante).
    document.getElementById("cpMonto").addEventListener("blur", recalcularResumenComprobante);

    document.getElementById("btnAplicarPago").addEventListener("click", manejarClickAplicarPago);
}

function manejarArchivoComprobante(archivos) {
    if (!archivos || archivos.length === 0) return;

    const archivo = archivos[0];
    const tiposValidos = ["image/", "application/pdf"];
    const esValido = tiposValidos.some(tipo => archivo.type.startsWith(tipo));

    if (!esValido) {
        mostrarToast("Solo se aceptan imágenes o archivos PDF.", 'error');
        return;
    }

    comprobanteContexto.archivo = archivo;
    abrirPasoDosComprobante();
}

function abrirPasoDosComprobante() {
    document.getElementById("cpProveedorTitulo").textContent = comprobanteContexto.proveedor;
    document.getElementById("cpFacturasSub").textContent = `Pertenecientes a ${comprobanteContexto.proveedor}`;
    document.getElementById("cpFecha").value = "";
    document.getElementById("cpMonto").value = "";
    document.getElementById("cpCuenta").value = "";

    // El paso 2 se puede reabrir con otro archivo: la justificación arranca limpia.
    comprobanteContexto.diferenciaValor = null;
    comprobanteContexto.diferenciaEstado = 'sin_diferencia';
    document.getElementById("cpBloqueJustificacion").classList.add("invoxa-oculto");
    document.getElementById("cpJustificacion").value = "";

    pintarFacturasComprobante();

    document.getElementById("pasoComprobante1").hidden = true;
    document.getElementById("pasoComprobante2").hidden = false;

    recalcularResumenComprobante();
}

// Checklist del paso 2: solo facturas "Autorizada" del mismo proveedor que la
// factura que abrió el asistente. Se filtra en memoria sobre facturasCompletas
// (ya cargado por cargarFacturas()), sin pedir nada nuevo al backend.
// Construye el DOM con createElement/textContent (nunca innerHTML), mismo
// criterio que pintarConceptos y Alertas.js en este mismo módulo.
function pintarFacturasComprobante() {
    const contenedor = document.getElementById("cpFacturasLista");
    contenedor.replaceChildren();

    const pendientes = facturasCompletas.filter(f =>
        obtenerEstado(f) === "Autorizada" && obtenerNombreProveedor(f) === comprobanteContexto.proveedor
    );

    pendientes.forEach(factura => {
        const codigo = obtenerCodigo(factura);
        const total = obtenerTotal(factura);
        const marcada = String(codigo) === String(comprobanteContexto.facturaOrigen);

        const fila = document.createElement("label");
        fila.className = "invoxa-comp-factura-item";

        const check = document.createElement("input");
        check.type = "checkbox";
        check.className = "invoxa-comp-factura-check";
        check.dataset.codigo = codigo;
        check.dataset.total = total;
        check.checked = marcada;
        check.addEventListener("change", recalcularResumenComprobante);

        const info = document.createElement("span");
        info.className = "invoxa-comp-factura-info";
        const nombre = document.createElement("strong");
        nombre.textContent = codigo;
        const fechaEmision = document.createElement("span");
        fechaEmision.textContent = `Fecha emisión: ${formatearFechaTabla(obtenerFechaEmision(factura))}`;
        info.appendChild(nombre);
        info.appendChild(fechaEmision);

        const monto = document.createElement("span");
        monto.className = "invoxa-comp-factura-monto";
        monto.textContent = formatearMoneda(total);

        fila.appendChild(check);
        fila.appendChild(info);
        fila.appendChild(monto);
        contenedor.appendChild(fila);
    });
}

// Recalcula el resumen de asignación en vivo. El botón "Aplicar pago" se
// habilita en cuanto los datos básicos están completos (fecha, cuenta,
// monto, al menos una factura marcada), aunque la diferencia de monto
// siga sin resolver: es manejarClickAplicarPago() quien decide en el click
// si envía, vuelve a preguntar, o pide la justificación (ver esa función).
function recalcularResumenComprobante() {
    const monto = parseFloat(document.getElementById("cpMonto").value) || 0;
    const marcadas = Array.from(document.querySelectorAll(".invoxa-comp-factura-check:checked"));
    const seleccionado = marcadas.reduce((suma, chk) => suma + Number(chk.dataset.total), 0);
    const restante = Math.round((monto - seleccionado) * 100) / 100;

    document.getElementById("cpTotalComprobante").textContent = formatearMoneda(monto);
    document.getElementById("cpFacturasSeleccionadas").textContent = "-" + formatearMoneda(seleccionado);
    document.getElementById("cpRestante").textContent = formatearMoneda(restante);

    const fecha = document.getElementById("cpFecha").value;
    const cuenta = document.getElementById("cpCuenta").value;
    const bloqueJustificacion = document.getElementById("cpBloqueJustificacion");
    const datosBase = marcadas.length > 0 && !!fecha && /^\d{18}$/.test(cuenta) && monto > 0;

    if (restante === 0) {
        comprobanteContexto.diferenciaEstado = 'sin_diferencia';
        comprobanteContexto.diferenciaValor = null;
        bloqueJustificacion.classList.add("invoxa-oculto");
    } else if (monto > 0 && marcadas.length > 0) {
        const montoEnfocado = document.activeElement === document.getElementById("cpMonto");
        const yaResuelta = comprobanteContexto.diferenciaEstado === 'confirmada'
            || comprobanteContexto.diferenciaEstado === 'rechazada';

        // Se pregunta la primera vez que aparece la diferencia, y de nuevo si el
        // usuario siguió moviendo el monto después de responder — pero solo
        // cuando "Monto pagado" ya perdió el foco (ver listener de "blur" en
        // configurarModalComprobante). Si no, "100" dispararía la alerta con
        // solo teclear "1", antes de terminar de escribir la cantidad.
        if (!montoEnfocado && (comprobanteContexto.diferenciaEstado === 'sin_diferencia'
            || (yaResuelta && comprobanteContexto.diferenciaValor !== restante))) {
            comprobanteContexto.diferenciaValor = restante;
            comprobanteContexto.diferenciaEstado = 'pendiente';
            bloqueJustificacion.classList.add("invoxa-oculto");
            preguntarPorDiferencia(); // sin await: el diálogo se resuelve aparte
        } else if (comprobanteContexto.diferenciaEstado === 'confirmada'
            && comprobanteContexto.diferenciaValor === restante) {
            bloqueJustificacion.classList.remove("invoxa-oculto");
        } else if (montoEnfocado) {
            bloqueJustificacion.classList.add("invoxa-oculto");
        }
    }

    document.getElementById("btnAplicarPago").disabled = !datosBase;
}

// Pregunta por una diferencia recién detectada. Usa el confirm propio del
// proyecto (Alertas.js), igual que descartarXmlPendiente.
async function preguntarPorDiferencia() {
    const confirmado = await mostrarConfirmacion(
        "¿Está seguro del monto ingresado a pagar?",
        { titulo: "Monto distinto al debido" }
    );
    if (comprobanteContexto.diferenciaEstado !== 'pendiente') return; // el usuario ya cambió el monto mientras se mostraba el diálogo

    comprobanteContexto.diferenciaEstado = confirmado ? 'confirmada' : 'rechazada';
    document.getElementById("cpBloqueJustificacion").classList.toggle("invoxa-oculto", !confirmado);
    if (confirmado) document.getElementById("cpJustificacion").focus();

    recalcularResumenComprobante();
}

// Intercepta el click en "Aplicar pago". Con el restante en $0 aplica el
// pago directo. Si hay una diferencia sin resolver (el usuario canceló la
// alerta, o nunca llegó a responderla) vuelve a preguntar en vez de no
// hacer nada — antes el botón se quedaba deshabilitado y un reintento no
// tenía ningún efecto. Si ya la confirmó pero dejó la justificación vacía,
// la pide antes de enviar.
async function manejarClickAplicarPago() {
    const monto = parseFloat(document.getElementById("cpMonto").value) || 0;
    const seleccionado = Array.from(document.querySelectorAll(".invoxa-comp-factura-check:checked"))
        .reduce((suma, chk) => suma + Number(chk.dataset.total), 0);
    const restante = Math.round((monto - seleccionado) * 100) / 100;

    if (restante !== 0) {
        const yaConfirmada = comprobanteContexto.diferenciaEstado === 'confirmada'
            && comprobanteContexto.diferenciaValor === restante;

        if (!yaConfirmada) {
            comprobanteContexto.diferenciaValor = restante;
            comprobanteContexto.diferenciaEstado = 'pendiente';
            preguntarPorDiferencia();
            return;
        }

        if (document.getElementById("cpJustificacion").value.trim() === '') {
            mostrarToast("Agrega la justificación del monto antes de aplicar el pago.", 'error');
            document.getElementById("cpJustificacion").focus();
            return;
        }
    }

    await enviarComprobante();
}

async function enviarComprobante() {
    const marcadas = Array.from(document.querySelectorAll(".invoxa-comp-factura-check:checked"))
        .map(chk => Number(chk.dataset.codigo));

    const formData = new FormData();
    formData.append("archivo", comprobanteContexto.archivo);
    formData.append("fecha", document.getElementById("cpFecha").value);
    formData.append("monto_pagado", document.getElementById("cpMonto").value);
    formData.append("cuenta", document.getElementById("cpCuenta").value);
    formData.append("facturas", JSON.stringify(marcadas));
    formData.append("num_usuario", obtenerSesion()?.num ?? "");

    // Solo viaja cuando el monto difiere y el usuario ya lo confirmó.
    if (comprobanteContexto.diferenciaEstado === 'confirmada') {
        formData.append("justificacion", document.getElementById("cpJustificacion").value.trim());
    }

    try {
        await peticionJson(URL_API_PAGO, {
            method: "PATCH",
            body: formData, // sin Content-Type: el navegador pone el boundary de multipart
        });

        mostrarToast("Pago aplicado correctamente.", 'exito');
        cerrarModalComprobante();
        cargarFacturas(); // refresca la tabla para que se vean los nuevos estados "Pagada"
        refrescarNotificaciones();
    } catch (error) {
        console.error("Error al aplicar el pago:", error);
        mostrarToast("No se pudo aplicar el pago: " + error.message, 'error');
    }
}

async function descargarComprobante(numFactura) {
    await descargarArchivo(URL_API_DESCARGAR_COMPROBANTE(numFactura), `comprobante_${numFactura}`, "Esta factura no tiene comprobante disponible.");
    refrescarNotificaciones();
}
