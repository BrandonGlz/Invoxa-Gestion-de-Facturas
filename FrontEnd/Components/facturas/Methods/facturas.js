// Rutas base 
const RUTA_ICONOS = "/Invoxa/FrontEnd/Api/content/facturas/";
const URL_API = "http://localhost:8000/api/facturas/";
const URL_API_INSERT = "http://localhost:8000/api/facturas/insert/";
const URL_API_UPDATE = "http://localhost:8000/api/facturas/autorizar/";
const URL_API_PROVEEDORES = "http://localhost:8000/api/proveedores/";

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

export function init() {
    pintarTabla([]);
    configurarEventos();
    cargarFacturas();
    cargarProveedores();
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
}

async function enviarNuevaFactura() {
    const numProveedor = parseInt(document.getElementById("fProveedor").value);

    if (!numProveedor) {
        alert("Selecciona un proveedor.");
        return;
    }

    const datosFactura = {
        descripcion: document.getElementById("fDescripcion").value.trim(),
        fecha_emision: document.getElementById("fFechaEmision").value,
        precio_unitario: parseFloat(document.getElementById("fPrecioUnitario").value),
        cantidad: parseInt(document.getElementById("fCantidad").value),
        tasa_iva: parseFloat(document.getElementById("fTasaIva").value),
        limite_pago: document.getElementById("fLimitePago").value,
        estado: "REC", // toda factura nueva entra como "Recibida"
        proveedor: numProveedor,
        comprobante: null, // se asigna después, cuando se suba el comprobante de pago
    };

    try {
        const resultado = await peticionJson(URL_API_INSERT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datosFactura),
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
            body: JSON.stringify({ num: numFactura }),
        });

        console.log("Factura autorizada:", resultado);
        cargarFacturas(); // recarga la tabla para que se vea el nuevo estado y los botones correctos
    } catch (error) {
        console.error("Error al autorizar factura:", error);
        alert("No se pudo autorizar la factura: " + error.message);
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

function configurarEventos() {
    document.getElementById("inputBusqueda").addEventListener("input", aplicarFiltros);
    document.getElementById("selectEstados").addEventListener("change", aplicarFiltros);

    document.getElementById("facturasBody").addEventListener("click", (e) => {
        const boton = e.target.closest(".invoxa-btn-accion");
        if (!boton || boton.disabled) return;

        const accion = boton.dataset.accion;
        const codigo = boton.dataset.codigo;

        if (accion === "autorizar") {
            autorizarFactura(codigo);
        } else {
            // Acciones "ver" y "descargar" todavía no están conectadas a nada real.
            console.log("Acción:", accion, "Factura:", codigo);
        }
    });

    document.getElementById("btnAgregar").addEventListener("click", abrirModalCargarFactura);
    document.getElementById("btnAgregarForm").addEventListener("click", abrirModalAgregarForm);

    configurarModalCargarFactura();
    configurarModalAgregarForm();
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

function manejarArchivosSeleccionados(archivos) {
    if (!archivos || archivos.length === 0) return;

    Array.from(archivos).forEach(archivo => {
        console.log("Archivo recibido:", archivo.name, archivo.type, archivo.size + " bytes");
    });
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

        return coincideTexto && coincideEstado;
    });

    pintarTabla(filtradas);
}