// Rutas base 
const RUTA_ICONOS = "/Invoxa/FrontEnd/Api/content/facturas/";
const URL_API = "http://localhost:8000/api/facturas/";
const URL_API_INSERT = "http://localhost:8000/api/facturas/insert/";
const URL_API_UPDATE = "http://localhost:8000/api/facturas/autorizar/";
const URL_API_PROVEEDORES = "http://localhost:8000/api/proveedores/";
const URL_API_CARGAR_XML = URL_API + "cargar-xml/";
const URL_API_CONCEPTO = URL_API + "conceptos/";
const URL_API_FACTURA_CONCEPTO = URL_API + "conceptos/asociar/";
const URL_API_DESCARGAR_XML = (num) => `http://localhost:8000/api/facturas/${num}/descargar-xml/`;
const URL_API_DETALLE = (num) => `${URL_API}${num}/`;
const URL_API_XML_PENDIENTES = URL_API + "xml-pendientes/";
const URL_API_DESCARGAR_XML_PENDIENTE = (num) => `${URL_API_XML_PENDIENTES}${num}/descargar/`;
const URL_API_DESCARTAR_XML_PENDIENTE = (num) => `${URL_API_XML_PENDIENTES}${num}/descartar/`;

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
}

// Llamadas a la API
async function peticionJson(url, opciones) {
    const respuesta = await fetch(url, opciones);
    const tipoContenido = respuesta.headers.get("content-type") || "";

    if (!tipoContenido.includes("application/json")) {
        throw new Error(
            `El servidor respondió con estado ${respuesta.status} y no devolvió JSON. ` +
            `Verifica que la ruta ${url} exista en tus urls.py.`
        );
    }

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
        throw new Error(resultado.error || "Ocurrió un error inesperado en el servidor.");
    }

    return resultado;
}

async function cargarFacturas() {
    try {
        const respuesta = await fetch(URL_API);

        if (!respuesta.ok) {
            throw new Error("La API respondió con error: " + respuesta.status);
        }

        const datos = await respuesta.json();
        console.log("Respuesta real de la API:", datos); // quítalo cuando ya confirmes los nombres de campo
        facturasCompletas = Array.isArray(datos) ? datos : [];
    } catch (error) {
        console.error("Error al cargar facturas:", error);
        facturasCompletas = [];
    }

    pintarTabla(facturasCompletas);
}

async function cargarProveedores() {
    try {
        const respuesta = await fetch(URL_API_PROVEEDORES);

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
        alert("Selecciona un proveedor.");
        return;
    }

    const descripcion = document.getElementById("fDescripcion").value.trim();
    const precioUnitario = parseFloat(document.getElementById("fPrecioUnitario").value);
    const cantidad = parseInt(document.getElementById("fCantidad").value);

    const datosFactura = {
        fecha_emision: document.getElementById("fFechaEmision").value,
        precio_unitario: precioUnitario,
        cantidad: cantidad,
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

        const concepto = await peticionJson(URL_API_CONCEPTO, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ descripcion }),
        });

        await peticionJson(URL_API_FACTURA_CONCEPTO, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                factura: resultado.num,
                concepto: concepto.num,
                cantidad: cantidad,
                precio_unitario: precioUnitario,
            }),
        });

        console.log("Factura creada con número:", resultado.num);
        cerrarModalAgregarForm();
        document.getElementById("formAgregarFactura").reset();
        calcularValoresFactura();
        cargarFacturas(); // recarga la tabla con la nueva factura
    } catch (error) {
        console.error("Error al crear factura:", error);
        alert("No se pudo crear la factura: " + error.message);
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
    } catch (error) {
        console.error("Error al autorizar factura:", error);
        alert("No se pudo autorizar la factura: " + error.message);
    }
}

async function descargarXml(numFactura) {
    try {
        const respuesta = await fetch(URL_API_DESCARGAR_XML(numFactura));

        if (respuesta.status === 404) {
            const datos = await respuesta.json();
            alert(datos.error || "Esta factura no tiene XML disponible.");
            return;
        }

        if (!respuesta.ok) {
            alert("No se pudo descargar el XML. Error: " + respuesta.status);
            return;
        }

        const blob = await respuesta.blob();
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = `factura_${numFactura}.xml`;
        enlace.click();
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error("Error al descargar XML:", error);
        alert("No se pudo descargar el XML: " + error.message);
    }
}

// Escapa texto que viene de una fuente no confiable (ej. remitente/asunto de
// un correo externo) antes de insertarlo en el DOM vía innerHTML.
function escaparHtml(texto) {
    const div = document.createElement("div");
    div.textContent = texto ?? "";
    return div.innerHTML;
}

async function cargarXmlPendientes() {
    try {
        const respuesta = await fetch(URL_API_XML_PENDIENTES);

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
                    No hay XML pendientes de revisión.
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
            <td>${formatearFecha(pendiente.fecha_recepcion)}</td>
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
    try {
        const respuesta = await fetch(URL_API_DESCARGAR_XML_PENDIENTE(num));

        if (!respuesta.ok) {
            const datos = await respuesta.json().catch(() => ({}));
            alert(datos.error || "No se pudo descargar el XML.");
            return;
        }

        const blob = await respuesta.blob();
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = `pendiente_${num}.xml`;
        enlace.click();
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error("Error al descargar XML pendiente:", error);
        alert("No se pudo descargar el XML: " + error.message);
    }
}

async function descartarXmlPendiente(num) {
    try {
        const respuesta = await fetch(URL_API_DESCARTAR_XML_PENDIENTE(num), { method: "PATCH" });

        if (!respuesta.ok) {
            const datos = await respuesta.json().catch(() => ({}));
            alert(datos.error || "No se pudo descartar el pendiente.");
            return;
        }

        cargarXmlPendientes();
    } catch (error) {
        console.error("Error al descartar XML pendiente:", error);
        alert("No se pudo descartar el pendiente: " + error.message);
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
            <td>${obtenerCodigo(factura)}</td>
            <td>${obtenerNombreProveedor(factura)}</td>
            <td>${formatearFecha(obtenerFechaEmision(factura))}</td>
            <td>$${Number(obtenerTotal(factura)).toFixed(2)}</td>
            <td>${formatearFecha(obtenerLimitePago(factura))}</td>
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
    return `<span class="invoxa-badge-estado ${clase}">${descripcionEstado ?? ""}</span>`;
}

function obtenerBotonesAccion(factura) {
    const estado = obtenerEstado(factura);
    const codigo = obtenerCodigo(factura);
    let botonPrincipal = "";

    if (estado === "Recibida") {
        botonPrincipal = crearBoton(ICONOS.autorizar, "autorizar", codigo, false, "invoxa-btn-primario");
    } else if (estado === "Autorizada") {
        botonPrincipal = crearBoton(ICONOS.comprobante, "subir-comprobante", codigo, false, "invoxa-btn-primario");
    }

    const botonVer = crearBoton(ICONOS.ver, "ver", codigo, false, "invoxa-btn-secundario");
    const botonDescargar = crearBoton(ICONOS.descargar, "descargar", codigo, false, "invoxa-btn-secundario");

    return botonPrincipal + botonVer + botonDescargar;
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

function formatearFecha(fecha) {
    if (!fecha) return "";
    return String(fecha).split("T")[0];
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

    obtenerElemento("facturasBody")?.addEventListener("click", (e) => {
        const boton = e.target.closest(".invoxa-btn-accion");
        if (!boton || boton.disabled) return;

        const accion = boton.dataset.accion;
        const codigo = boton.dataset.codigo;

        if (accion === "autorizar") {
            autorizarFactura(codigo);
        } else if (accion === "descargar") {
            descargarXml(codigo);
        } else if (accion === "ver") {
            abrirModalVerFactura(codigo);
        } else {
            console.log("Acción:", accion, "Factura:", codigo);
        }
    });

    obtenerElemento("btnAgregar")?.addEventListener("click", abrirModalCargarFactura);
    obtenerElemento("btnAgregarForm")?.addEventListener("click", abrirModalAgregarForm);

    obtenerElemento("btnTogglePendientesXml")?.addEventListener("click", toggleVistaPendientesXml);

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
        alert("No se pudo cargar el detalle de la factura: " + error.message);
        return;
    }

    // Emisor: datos reales del proveedor. El correo puede venir vacío
    // (un proveedor puede no tener contacto registrado).
    document.getElementById("detEmisorNombre").textContent = detalle.emisor_nombre || "—";
    document.getElementById("detEmisorRfc").textContent = detalle.emisor_rfc ? "RFC: " + detalle.emisor_rfc : "";
    document.getElementById("detEmisorCorreo").textContent = detalle.emisor_correo || "";

    // Receptor: la BD no lo almacena, se muestra vacío.
    document.getElementById("detReceptorNombre").textContent = "";
    document.getElementById("detReceptorRfc").textContent = "";
    document.getElementById("detReceptorCorreo").textContent = "";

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
    document.getElementById("detArchivosVacio").hidden = detalle.tiene_pdf || detalle.tiene_xml;

    document.getElementById("modalVerFactura").classList.add("invoxa-modal-abierto");
}

function cerrarModalVerFactura() {
    document.getElementById("modalVerFactura").classList.remove("invoxa-modal-abierto");
}

function configurarModalVerFactura() {
    const overlay = document.getElementById("modalVerFactura");

    document.getElementById("btnCerrarModalVer").addEventListener("click", cerrarModalVerFactura);
    document.getElementById("btnRegresarVer").addEventListener("click", cerrarModalVerFactura);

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
        alert(mensaje);

        cerrarModalCargarFactura();
        cargarFacturas(); // refresca la tabla para que aparezca la nueva factura sin recargar
    } catch (error) {
        // 400: mensaje de validación del backend (proveedor no registrado, no-XML,
        // malformado, RFC receptor incorrecto). 500/red: error inesperado.
        // No se oculta el mensaje: es lo que le dice al usuario por qué se rechazó.
        console.error("Error al cargar factura por XML:", error);
        alert("No se pudo cargar la factura: " + error.message);
    } finally {
        // Limpia el input para poder volver a seleccionar el mismo archivo.
        const input = document.getElementById("inputArchivo");
        if (input) input.value = "";
    }
}

//agregar factura campo por campo

function abrirModalAgregarForm() {
    document.getElementById("modalAgregarForm").classList.add("invoxa-modal-abierto");
    calcularValoresFactura();
}

function cerrarModalAgregarForm() {
    document.getElementById("modalAgregarForm").classList.remove("invoxa-modal-abierto");
}

function configurarModalAgregarForm() {
    const overlay = document.getElementById("modalAgregarForm");
    const form = document.getElementById("formAgregarFactura");

    document.getElementById("btnCerrarModalForm").addEventListener("click", cerrarModalAgregarForm);
    document.getElementById("btnCancelarForm").addEventListener("click", cerrarModalAgregarForm);

    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cerrarModalAgregarForm();
    });

    // Recalcular en vivo cada vez que cambian precio, cantidad o tasa de IVA
    ["fPrecioUnitario", "fCantidad", "fTasaIva"].forEach(id => {
        document.getElementById(id).addEventListener("input", calcularValoresFactura);
    });

    form.addEventListener("submit", (e) => {
        e.preventDefault();
        enviarNuevaFactura();
    });
}

function calcularValoresFactura() {
    const precioUnitario = parseFloat(document.getElementById("fPrecioUnitario").value) || 0;
    const cantidad = parseInt(document.getElementById("fCantidad").value) || 0;
    const tasaIva = parseFloat(document.getElementById("fTasaIva").value) || 0;

    const subTotal = precioUnitario * cantidad;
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
    if (usarEmision) fechas.push(formatearFecha(obtenerFechaEmision(factura)));
    if (usarLimite) fechas.push(formatearFecha(obtenerLimitePago(factura)));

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