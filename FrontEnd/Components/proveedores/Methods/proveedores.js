import { mostrarToast } from "../../../Js/Alertas.js";
import { escaparHtml, escaparAtributo } from "../../../Js/Escapar.js";
import { mensajeErrorSeguro } from "../../../Js/Errores.js";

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

// Proveedores que trae cada página de la API. El backend pagina por offset y el
// buscador sigue trabajando en el cliente, sobre lo que ya se descargó.
const TAMANO_PAGINA = 50;

let proveedoresCompletos = [];
let sucursalesCompletas = [];
let numProveedorEditando = null;

// Paginación: última página traída, si el servidor dice que quedan más, y una
// bandera para no disparar dos peticiones encimadas con doble clic.
let paginaProveedores = 0;
let hayMasProveedores = false;
let cargandoProveedores = false;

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
    configurarModalProveedor();
    cargarKpis();
    cargarProveedores();
    cargarSucursales();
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
        console.error("Error al cargar KPIs de proveedores:", error);
    }

    pintarKpis(info);
}

// Trae una página de proveedores. Con `reiniciar` (el caso normal: primera
// carga o recarga tras guardar) descarta lo que había y pide la página 1; sin
// él, concatena la siguiente página a lo que ya está en memoria.
async function cargarProveedores({ reiniciar = true } = {}) {
    if (cargandoProveedores) return;
    cargandoProveedores = true;

    if (reiniciar) {
        proveedoresCompletos = [];
        paginaProveedores = 0;
        hayMasProveedores = false;
    }

    const pagina = paginaProveedores + 1;

    try {
        const respuesta = await fetch(
            `${URL_API_TABLA}?pagina=${pagina}&tamano_pagina=${TAMANO_PAGINA}`,
            { credentials: 'include' },
        );
        if (!respuesta.ok) throw new Error("La API de proveedores respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        const resultados = Array.isArray(datos?.resultados) ? datos.resultados : [];

        proveedoresCompletos = proveedoresCompletos.concat(resultados);
        paginaProveedores = pagina;
        hayMasProveedores = Boolean(datos?.hay_mas);
    } catch (error) {
        console.error("Error al cargar proveedores:", error);
        hayMasProveedores = false;
    } finally {
        cargandoProveedores = false;
    }

    // Se repinta con aplicarBusqueda y no con pintarTabla directo para que, al
    // traer una página nueva, siga respetándose lo que haya escrito el usuario
    // en el buscador.
    aplicarBusqueda();
    actualizarBotonCargarMas();
}

function actualizarBotonCargarMas() {
    const boton = document.getElementById("btnCargarMasProveedores");
    if (!boton) return;

    boton.hidden = !hayMasProveedores;
    boton.disabled = cargandoProveedores;
    boton.textContent = cargandoProveedores ? "Cargando…" : "Cargar más proveedores";
}

async function cargarMasProveedores() {
    const boton = document.getElementById("btnCargarMasProveedores");
    if (boton) {
        boton.disabled = true;
        boton.textContent = "Cargando…";
    }
    await cargarProveedores({ reiniciar: false });
}

async function cargarSucursales() {
    try {
        const respuesta = await fetch(URL_API_SUCURSALES, { credentials: 'include' });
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
            <td>${escaparHtml(proveedor.nombre)}</td>
            <td>${escaparHtml(proveedor.rfc)}</td>
            <td>${escaparHtml(proveedor.correo)}</td>
            <td>${obtenerBadgeEstado(proveedor.estado)}</td>
            <td>${escaparHtml(proveedor.facturas ?? 0)}</td>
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
    return `<span class="invoxa-badge-estado ${clase}">${escaparHtml(estado)}</span>`;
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
            <input type="email" class="invoxa-input" value="${escaparAtributo(correo)}" placeholder="contacto@proveedor.com">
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
            mostrarToast("Completa nombre, teléfono y correo de la sucursal.", "error");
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
            mostrarToast("No se pudo dar de alta la sucursal: " + error.message, "error");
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
    // El modal es compartido con "Editar": reactiva los campos que ese flujo
    // pudo haber dejado bloqueados.
    aplicarPermisosCamposProveedor(false);
    document.getElementById("proveedorModalTitulo").textContent = "Agregar proveedor";
    document.getElementById("pNombre").value = "";
    document.getElementById("pRfc").value = "";
    document.getElementById("pEstado").value = "HAB";
    pintarSelectSucursales("");
    document.getElementById("contactosLista").innerHTML = "";
    agregarFilaContacto("");
    document.getElementById("proveedorModalOverlay").classList.add("invoxa-modal-abierto");
}

// Campos de identidad del proveedor: gerencia general solo puede tocar los
// contactos, así que al editar se le bloquean (el backend además los ignora).
const CAMPOS_IDENTIDAD_PROVEEDOR = ["pNombre", "pRfc", "pEstado", "pSucursal"];

function aplicarPermisosCamposProveedor(soloContactos) {
    CAMPOS_IDENTIDAD_PROVEEDOR.forEach(id => {
        const campo = document.getElementById(id);
        if (campo) campo.disabled = soloContactos;
    });

    // Dar de alta una sucursal no tiene sentido si no se puede asignar.
    const btnNuevaSucursal = document.getElementById("btnNuevaSucursal");
    if (btnNuevaSucursal) btnNuevaSucursal.disabled = soloContactos;
}

async function abrirModalEditar(numProveedor) {
    try {
        const proveedor = await peticionJson(URL_API_PROVEEDOR(numProveedor));

        numProveedorEditando = numProveedor;
        aplicarPermisosCamposProveedor(obtenerSesion()?.rol_codigo === 'GGL');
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
        mostrarToast("No se pudo cargar el proveedor: " + error.message, "error");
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
        mostrarToast("Completa el nombre y el RFC del proveedor.", "error");
        return;
    }

    if (!contactosSonValidos()) {
        mostrarToast("Revisa el formato de los correos de contacto.", "error");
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
                mostrarToast("No se pudo identificar tu sesión. Vuelve a iniciar sesión e intenta de nuevo.", "error");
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
        mostrarToast("No se pudo guardar el proveedor: " + error.message, "error");
    }
}

function configurarModalProveedor() {
    const overlay = document.getElementById("proveedorModalOverlay");
    if (!overlay) return;

    configurarListaContactos();
    configurarNuevaSucursal();

    // Dar de alta proveedores es exclusivo del administrador.
    const btnAgregarProveedor = document.getElementById("btnAgregarProveedor");
    if (btnAgregarProveedor) {
        btnAgregarProveedor.hidden = obtenerSesion()?.rol_codigo !== 'ADM';
        btnAgregarProveedor.addEventListener("click", abrirModalAgregar);
    }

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
    document.getElementById("btnCargarMasProveedores")?.addEventListener("click", cargarMasProveedores);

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
