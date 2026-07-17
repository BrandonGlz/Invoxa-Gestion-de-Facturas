const URL_API_KPIS = "http://localhost:8000/api/kpis/proveedores/";
const URL_API_TABLA = "http://localhost:8000/api/proveedores/tabla/";
const URL_API_INSERT = "http://localhost:8000/api/proveedores/insert/";
const URL_API_PROVEEDOR = (num) => `http://localhost:8000/api/proveedores/${num}/`;
const URL_API_SUCURSALES = "http://localhost:8000/api/proveedores/sucursales/";

const ICONOS = {
    editar: "/Invoxa/FrontEnd/Api/content/proveedores/editar.png",
    eliminar: "/Invoxa/FrontEnd/Api/content/proveedores/eliminar.png",
    arriba: "/Invoxa/FrontEnd/Api/content/proveedores/arriba.png",
    abajo: "/Invoxa/FrontEnd/Api/content/proveedores/abajo.png",
};

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let proveedoresCompletos = [];
let sucursalesCompletas = [];
let numProveedorEditando = null;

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
    configurarModalProveedor();
    cargarKpis();
    cargarProveedores();
    cargarSucursales();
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
        console.error("Error al cargar KPIs de proveedores:", error);
    }

    pintarKpis(info);
}

async function cargarProveedores() {
    try {
        const respuesta = await fetch(URL_API_TABLA);
        if (!respuesta.ok) throw new Error("La API de proveedores respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        proveedoresCompletos = Array.isArray(datos) ? datos : [];
    } catch (error) {
        console.error("Error al cargar proveedores:", error);
        proveedoresCompletos = [];
    }

    pintarTabla(proveedoresCompletos);
}

async function cargarSucursales() {
    try {
        const respuesta = await fetch(URL_API_SUCURSALES);
        if (!respuesta.ok) throw new Error("La API de sucursales respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        sucursalesCompletas = Array.isArray(datos) ? datos : [];
    } catch (error) {
        console.error("Error al cargar sucursales:", error);
        sucursalesCompletas = [];
    }

    pintarSelectSucursales();
}

// Pintado

function pintarKpis(info) {
    const kpis = info || {};

    document.getElementById("kpiTotalFacturas").textContent = kpis.total_facturas ?? 0;
    document.getElementById("kpiTotalProveedores").textContent = kpis.total_proveedores ?? 0;
    document.getElementById("kpiHabilitados").textContent = kpis.habilitados ?? 0;
    document.getElementById("kpiDeshabilitados").textContent = kpis.deshabilitados ?? 0;
}

function pintarTabla(lista) {
    const cuerpo = document.getElementById("proveedoresTableBody");
    if (!cuerpo) return;

    cuerpo.innerHTML = "";

    if (!lista || lista.length === 0) {
        cuerpo.innerHTML = `
            <tr class="invoxa-tabla-vacio">
                <td colspan="6">No se encontraron proveedores.</td>
            </tr>
        `;
        return;
    }

    lista.forEach(proveedor => {
        const fila = document.createElement("tr");

        fila.innerHTML = `
            <td>${proveedor.nombre ?? ""}</td>
            <td>${proveedor.rfc ?? ""}</td>
            <td>${proveedor.correo ?? ""}</td>
            <td>${obtenerBadgeEstado(proveedor.estado)}</td>
            <td>${proveedor.facturas ?? 0}</td>
            <td>
                <div class="invoxa-acciones-celda">
                    ${crearBotonEditar(proveedor.num)}
                </div>
            </td>
        `;

        cuerpo.appendChild(fila);
    });
}

function obtenerBadgeEstado(estado) {
    const clase = estado === "Habilitado" ? "invoxa-badge-verde" : "invoxa-badge-rojo";
    return `<span class="invoxa-badge-estado ${clase}">${estado ?? ""}</span>`;
}

function crearBotonEditar(numProveedor) {
    return `
        <button class="invoxa-btn-accion" data-accion="editar" data-codigo="${numProveedor}">
            <img src="${ICONOS.editar}" alt="editar">
        </button>
    `;
}

function pintarSelectSucursales(seleccionar) {
    const select = document.getElementById("pSucursal");
    if (!select) return;

    select.innerHTML = `<option value="">Sin sucursal</option>`;

    sucursalesCompletas.forEach(sucursal => {
        const opcion = document.createElement("option");
        opcion.value = sucursal.num;
        opcion.textContent = sucursal.nombre;
        select.appendChild(opcion);
    });

    if (seleccionar) select.value = seleccionar;
}

// Buscador (cliente)

function aplicarBusqueda() {
    const texto = (document.getElementById("proveedoresBuscar")?.value || "").trim().toLowerCase();

    if (!texto) {
        pintarTabla(proveedoresCompletos);
        return;
    }

    const filtrados = proveedoresCompletos.filter(proveedor => {
        const nombre = (proveedor.nombre || "").toLowerCase();
        const correo = (proveedor.correo || "").toLowerCase();
        return nombre.includes(texto) || correo.includes(texto);
    });

    pintarTabla(filtrados);
}

// Contactos dinámicos

function crearFilaContacto(correo) {
    const fila = document.createElement("div");
    fila.className = "invoxa-proveedores-contacto-fila";
    fila.innerHTML = `
        <div class="invoxa-proveedores-contacto-campo">
            <input type="email" class="invoxa-input" value="${correo ?? ""}" placeholder="contacto@proveedor.com">
            <span class="invoxa-proveedores-contacto-mensaje-error"></span>
        </div>
        <button type="button" class="invoxa-proveedores-contacto-accion invoxa-proveedores-eliminar" data-accion="eliminar" title="Eliminar">
            <img src="${ICONOS.eliminar}" alt="Eliminar">
        </button>
        <button type="button" class="invoxa-proveedores-contacto-accion" data-accion="subir" title="Subir">
            <img src="${ICONOS.arriba}" alt="Subir">
        </button>
        <button type="button" class="invoxa-proveedores-contacto-accion" data-accion="bajar" title="Bajar">
            <img src="${ICONOS.abajo}" alt="Bajar">
        </button>
    `;
    return fila;
}

function agregarFilaContacto(correo) {
    const lista = document.getElementById("contactosLista");
    lista.appendChild(crearFilaContacto(correo));
}

function validarCampoCorreo(input) {
    const mensaje = input.closest(".invoxa-proveedores-contacto-campo")?.querySelector(".invoxa-proveedores-contacto-mensaje-error");
    const valor = input.value.trim();
    const valido = !valor || REGEX_CORREO.test(valor);

    input.classList.toggle("invoxa-input-invalido", !valido);
    if (mensaje) mensaje.textContent = valido ? "" : "Formato de correo inválido.";

    return valido;
}

function obtenerContactos() {
    return [...document.querySelectorAll("#contactosLista input")]
        .map(input => input.value.trim())
        .filter(Boolean);
}

function contactosSonValidos() {
    const inputs = [...document.querySelectorAll("#contactosLista input")];
    let todosValidos = true;

    inputs.forEach(input => {
        if (!validarCampoCorreo(input)) todosValidos = false;
    });

    return todosValidos;
}

function configurarListaContactos() {
    const lista = document.getElementById("contactosLista");

    lista.addEventListener("input", (e) => {
        if (e.target.matches("input")) validarCampoCorreo(e.target);
    });

    lista.addEventListener("click", (e) => {
        const boton = e.target.closest(".invoxa-proveedores-contacto-accion");
        if (!boton) return;

        const fila = boton.closest(".invoxa-proveedores-contacto-fila");
        const accion = boton.dataset.accion;

        if (accion === "eliminar") {
            fila.remove();
        } else if (accion === "subir" && fila.previousElementSibling) {
            lista.insertBefore(fila, fila.previousElementSibling);
        } else if (accion === "bajar" && fila.nextElementSibling) {
            lista.insertBefore(fila.nextElementSibling, fila);
        }
    });

    document.getElementById("btnAgregarContacto")?.addEventListener("click", () => {
        agregarFilaContacto("");
    });
}

// Sucursal nueva (alta inline)

function configurarNuevaSucursal() {
    const box = document.getElementById("nuevaSucursalBox");

    document.getElementById("btnNuevaSucursal")?.addEventListener("click", () => {
        box.classList.remove("invoxa-oculto");
    });

    document.getElementById("btnCancelarNuevaSucursal")?.addEventListener("click", () => {
        limpiarNuevaSucursal();
        box.classList.add("invoxa-oculto");
    });

    document.getElementById("btnGuardarNuevaSucursal")?.addEventListener("click", async () => {
        const nombre = document.getElementById("nsNombre").value.trim();
        const rfc = document.getElementById("nsRfc").value.trim();
        const celular = document.getElementById("nsCelular").value.trim();
        const correo = document.getElementById("nsCorreo").value.trim();

        if (!nombre || !celular || !correo) {
            alert("Completa nombre, teléfono y correo de la sucursal.");
            return;
        }

        try {
            const resultado = await peticionJson(URL_API_SUCURSALES, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ nombre, rfc, num_celular: celular, correo }),
            });

            await cargarSucursales();
            pintarSelectSucursales(resultado.num);
            limpiarNuevaSucursal();
            box.classList.add("invoxa-oculto");
        } catch (error) {
            console.error("Error al dar de alta la sucursal:", error);
            alert("No se pudo dar de alta la sucursal: " + error.message);
        }
    });
}

function limpiarNuevaSucursal() {
    ["nsNombre", "nsRfc", "nsCelular", "nsCorreo"].forEach(id => {
        const campo = document.getElementById(id);
        if (campo) campo.value = "";
    });
}

// Modal agregar/editar proveedor

function abrirModalAgregar() {
    numProveedorEditando = null;
    document.getElementById("proveedorModalTitulo").textContent = "Agregar proveedor";
    document.getElementById("pNombre").value = "";
    document.getElementById("pRfc").value = "";
    document.getElementById("pEstado").value = "HAB";
    pintarSelectSucursales("");
    document.getElementById("contactosLista").innerHTML = "";
    agregarFilaContacto("");
    document.getElementById("proveedorModalOverlay").classList.add("invoxa-modal-abierto");
}

async function abrirModalEditar(numProveedor) {
    try {
        const proveedor = await peticionJson(URL_API_PROVEEDOR(numProveedor));

        numProveedorEditando = numProveedor;
        document.getElementById("proveedorModalTitulo").textContent = "Editar proveedor";
        document.getElementById("pNombre").value = proveedor.nombre || "";
        document.getElementById("pRfc").value = (proveedor.rfc || "").trim();
        document.getElementById("pEstado").value = proveedor.estado || "HAB";
        pintarSelectSucursales(proveedor.sucursal || "");

        const lista = document.getElementById("contactosLista");
        lista.innerHTML = "";
        const contactos = proveedor.contactos && proveedor.contactos.length > 0 ? proveedor.contactos : [""];
        contactos.forEach(correo => agregarFilaContacto(correo));

        document.getElementById("proveedorModalOverlay").classList.add("invoxa-modal-abierto");
    } catch (error) {
        console.error("Error al cargar el proveedor:", error);
        alert("No se pudo cargar el proveedor: " + error.message);
    }
}

function cerrarModalProveedor() {
    document.getElementById("proveedorModalOverlay").classList.remove("invoxa-modal-abierto");
    document.getElementById("nuevaSucursalBox").classList.add("invoxa-oculto");
    limpiarNuevaSucursal();
}

async function guardarProveedor() {
    const nombre = document.getElementById("pNombre").value.trim();
    const rfc = document.getElementById("pRfc").value.trim();
    const estado = document.getElementById("pEstado").value;
    const sucursal = document.getElementById("pSucursal").value || null;
    const contactos = obtenerContactos();

    if (!nombre || !rfc) {
        alert("Completa el nombre y el RFC del proveedor.");
        return;
    }

    if (!contactosSonValidos()) {
        alert("Revisa el formato de los correos de contacto.");
        return;
    }

    const payload = { nombre, rfc, estado, sucursal, contactos };

    try {
        if (numProveedorEditando) {
            await peticionJson(URL_API_PROVEEDOR(numProveedorEditando), {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
        } else {
            const sesion = obtenerSesion();
            if (!sesion || !sesion.num) {
                alert("No se pudo identificar tu sesión. Vuelve a iniciar sesión e intenta de nuevo.");
                return;
            }
            payload.num_usuario = sesion.num;

            await peticionJson(URL_API_INSERT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
        }

        cerrarModalProveedor();
        cargarKpis();
        cargarProveedores();
    } catch (error) {
        console.error("Error al guardar el proveedor:", error);
        alert("No se pudo guardar el proveedor: " + error.message);
    }
}

function configurarModalProveedor() {
    const overlay = document.getElementById("proveedorModalOverlay");
    if (!overlay) return;

    configurarListaContactos();
    configurarNuevaSucursal();

    document.getElementById("btnAgregarProveedor")?.addEventListener("click", abrirModalAgregar);
    document.getElementById("proveedorCerrar")?.addEventListener("click", cerrarModalProveedor);
    document.getElementById("btnCancelarProveedor")?.addEventListener("click", cerrarModalProveedor);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cerrarModalProveedor();
    });

    document.getElementById("btnGuardarProveedor")?.addEventListener("click", guardarProveedor);
}

// Eventos

function configurarEventos() {
    document.getElementById("proveedoresBuscar")?.addEventListener("input", aplicarBusqueda);

    document.getElementById("proveedoresTableBody")?.addEventListener("click", (e) => {
        const boton = e.target.closest(".invoxa-btn-accion");
        if (!boton) return;

        const accion = boton.dataset.accion;
        const codigo = boton.dataset.codigo;

        if (accion === "editar") {
            abrirModalEditar(codigo);
        }
    });
}
