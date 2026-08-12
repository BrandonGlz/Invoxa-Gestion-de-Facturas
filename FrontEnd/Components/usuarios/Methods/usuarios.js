import { mostrarToast } from "../../../Js/Alertas.js";
import { escaparHtml } from "../../../Js/Escapar.js";
import { formatearFechaHoraLocal } from "../../../Js/Fechas.js";
import { mensajeErrorSeguro } from "../../../Js/Errores.js";

const URL_API_KPIS = "http://localhost:8000/api/kpis/usuarios/";
const URL_API_TABLA = "http://localhost:8000/api/usuarios/tabla/";
const URL_API_PERSONA = "http://localhost:8000/api/usuarios/persona/";
const URL_API_INSERT = "http://localhost:8000/api/usuarios/insert/";
const URL_API_USUARIO = (num) => `http://localhost:8000/api/usuarios/${num}/`;

const ESPERA_ENTRE_PERSONA_Y_USUARIO_MS = 2000;
const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Usuarios que trae cada página de la API. El backend pagina por offset y el
// buscador sigue trabajando en el cliente, sobre lo que ya se descargó.
const TAMANO_PAGINA = 50;

const ICONOS = {
    editar: "/Invoxa/FrontEnd/Api/content/usuarios/editar.png",
};

let usuariosCompletos = [];
let numUsuarioEditando = null;

// Paginación: última página traída, si el servidor dice que quedan más, y una
// bandera para no disparar dos peticiones encimadas con doble clic.
let paginaUsuarios = 0;
let hayMasUsuarios = false;
let cargandoUsuarios = false;

function esperar(ms) {
    return new Promise(resolver => setTimeout(resolver, ms));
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
    configurarModalUsuario();
    cargarKpis();
    cargarUsuarios();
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
        console.error("Error al cargar KPIs de usuarios:", error);
    }

    pintarKpis(info);
}

// Trae una página de usuarios. Con `reiniciar` (el caso normal: primera carga o
// recarga tras guardar) descarta lo que había y pide la página 1; sin él,
// concatena la siguiente página a lo que ya está en memoria.
async function cargarUsuarios({ reiniciar = true } = {}) {
    if (cargandoUsuarios) return;
    cargandoUsuarios = true;

    if (reiniciar) {
        usuariosCompletos = [];
        paginaUsuarios = 0;
        hayMasUsuarios = false;
    }

    const pagina = paginaUsuarios + 1;

    try {
        const respuesta = await fetch(
            `${URL_API_TABLA}?pagina=${pagina}&tamano_pagina=${TAMANO_PAGINA}`,
            { credentials: 'include' },
        );
        if (!respuesta.ok) throw new Error("La API de usuarios respondió con error: " + respuesta.status);

        const datos = await respuesta.json();
        const resultados = Array.isArray(datos?.resultados) ? datos.resultados : [];

        usuariosCompletos = usuariosCompletos.concat(resultados);
        paginaUsuarios = pagina;
        hayMasUsuarios = Boolean(datos?.hay_mas);
    } catch (error) {
        console.error("Error al cargar usuarios:", error);
        hayMasUsuarios = false;
    } finally {
        cargandoUsuarios = false;
    }

    // Se repinta con aplicarBusqueda y no con pintarTabla directo para que, al
    // traer una página nueva, siga respetándose lo que haya escrito el usuario
    // en el buscador.
    aplicarBusqueda();
    actualizarBotonCargarMas();
}

function actualizarBotonCargarMas() {
    const boton = document.getElementById("btnCargarMasUsuarios");
    if (!boton) return;

    boton.hidden = !hayMasUsuarios;
    boton.disabled = cargandoUsuarios;
    boton.textContent = cargandoUsuarios ? "Cargando…" : "Cargar más usuarios";
}

async function cargarMasUsuarios() {
    const boton = document.getElementById("btnCargarMasUsuarios");
    if (boton) {
        boton.disabled = true;
        boton.textContent = "Cargando…";
    }
    await cargarUsuarios({ reiniciar: false });
}

// Pintado

function pintarKpis(info) {
    const kpis = info || {};

    document.getElementById("kpiTotalUsuarios").textContent = kpis.total_usuarios ?? 0;
    document.getElementById("kpiUsuariosActivos").textContent = kpis.activos ?? 0;
    document.getElementById("kpiHabilitados").textContent = kpis.habilitados ?? 0;
    document.getElementById("kpiDeshabilitados").textContent = kpis.deshabilitados ?? 0;
}

function pintarTabla(lista) {
    const cuerpo = document.getElementById("usuariosTableBody");
    if (!cuerpo) return;

    cuerpo.innerHTML = "";

    if (!lista || lista.length === 0) {
        cuerpo.innerHTML = `
            <tr class="invoxa-tabla-vacio">
                <td colspan="7">No se encontraron usuarios.</td>
            </tr>
        `;
        return;
    }

    lista.forEach(usuario => {
        const fila = document.createElement("tr");

        fila.innerHTML = `
            <td>${escaparHtml(usuario.usuario)}</td>
            <td>${escaparHtml(usuario.nombre)}</td>
            <td>${formatearFechaHoraLocal(usuario.ultimo_acceso)}</td>
            <td>${escaparHtml(usuario.correo)}</td>
            <td>${obtenerBadgeEstado(usuario.estado)}</td>
            <td>${escaparHtml(usuario.rol)}</td>
            <td>
                <div class="invoxa-acciones-celda">
                    ${crearBotonEditar(usuario.num)}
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

function crearBotonEditar(numUsuario) {
    return `
        <button class="invoxa-btn-accion" data-accion="editar" data-codigo="${numUsuario}">
            <img src="${ICONOS.editar}" alt="editar">
        </button>
    `;
}

// Buscador (cliente)

function aplicarBusqueda() {
    const texto = (document.getElementById("usuariosBuscar")?.value || "").trim().toLowerCase();

    if (!texto) {
        pintarTabla(usuariosCompletos);
        return;
    }

    const filtrados = usuariosCompletos.filter(usuario => {
        const nombreUsuario = (usuario.usuario || "").toLowerCase();
        const nombre = (usuario.nombre || "").toLowerCase();
        const correo = (usuario.correo || "").toLowerCase();
        return nombreUsuario.includes(texto) || nombre.includes(texto) || correo.includes(texto);
    });

    pintarTabla(filtrados);
}

// Modal agregar/editar usuario

function validarCampoCorreo(input) {
    const valor = input.value.trim();
    const valido = !valor || REGEX_CORREO.test(valor);
    input.classList.toggle("invoxa-input-invalido", !valido);
    return valido;
}

function abrirModalAgregar() {
    numUsuarioEditando = null;
    document.getElementById("usuarioModalTitulo").textContent = "Agregar usuario";
    document.getElementById("uNombrePila").value = "";
    document.getElementById("uPrimApell").value = "";
    document.getElementById("uSegApell").value = "";
    document.getElementById("uCorreo").value = "";
    document.getElementById("uCorreo").classList.remove("invoxa-input-invalido");
    document.getElementById("uRol").value = "ADM";
    document.getElementById("uEstado").value = "HAB";
    document.getElementById("uContrasena").value = "";
    document.getElementById("uContrasenaLabel").textContent = "Contraseña";
    document.getElementById("uContrasenaActual").value = "";
    document.getElementById("filaContrasenaActual").classList.add("invoxa-oculto");
    document.getElementById("usuarioModalOverlay").classList.add("invoxa-modal-abierto");
}

async function abrirModalEditar(numUsuario) {
    try {
        const usuario = await peticionJson(URL_API_USUARIO(numUsuario));

        numUsuarioEditando = numUsuario;
        document.getElementById("usuarioModalTitulo").textContent = "Editar usuario";
        document.getElementById("uNombrePila").value = usuario.nombre_pila || "";
        document.getElementById("uPrimApell").value = usuario.prim_apell || "";
        document.getElementById("uSegApell").value = usuario.seg_apell || "";
        document.getElementById("uCorreo").value = usuario.correo || "";
        document.getElementById("uCorreo").classList.remove("invoxa-input-invalido");
        document.getElementById("uRol").value = usuario.rol || "ADM";
        document.getElementById("uEstado").value = usuario.estado || "HAB";
        document.getElementById("uContrasena").value = "";
        document.getElementById("uContrasenaLabel").textContent = "Nueva contraseña (opcional)";
        document.getElementById("uContrasenaActual").value = "";
        document.getElementById("filaContrasenaActual").classList.add("invoxa-oculto");

        document.getElementById("usuarioModalOverlay").classList.add("invoxa-modal-abierto");
    } catch (error) {
        console.error("Error al cargar el usuario:", error);
        mostrarToast("No se pudo cargar el usuario: " + error.message, "error");
    }
}

function cerrarModalUsuario() {
    document.getElementById("usuarioModalOverlay").classList.remove("invoxa-modal-abierto");
}

async function guardarUsuario() {
    const nombrePila = document.getElementById("uNombrePila").value.trim();
    const primApell = document.getElementById("uPrimApell").value.trim();
    const segApell = document.getElementById("uSegApell").value.trim();
    const correoInput = document.getElementById("uCorreo");
    const correo = correoInput.value.trim();
    const rol = document.getElementById("uRol").value;
    const estado = document.getElementById("uEstado").value;
    const contrasena = document.getElementById("uContrasena").value.trim();
    const contrasenaActual = document.getElementById("uContrasenaActual").value.trim();

    if (!nombrePila || !primApell || !segApell || !correo) {
        mostrarToast("Completa nombre, apellidos y correo del usuario.", "error");
        return;
    }

    if (!validarCampoCorreo(correoInput)) {
        mostrarToast("Revisa el formato del correo.", "error");
        return;
    }

    if (!numUsuarioEditando && !contrasena) {
        mostrarToast("Asigna una contraseña para el usuario nuevo.", "error");
        return;
    }

    if (numUsuarioEditando && contrasena && !contrasenaActual) {
        mostrarToast("Para cambiar la contraseña debes confirmar la contraseña actual del usuario.", "error");
        return;
    }

    const botonGuardar = document.getElementById("btnGuardarUsuario");
    botonGuardar.disabled = true;
    const textoOriginal = botonGuardar.textContent;

    try {
        if (numUsuarioEditando) {
            await peticionJson(URL_API_USUARIO(numUsuarioEditando), {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    nombre_pila: nombrePila, prim_apell: primApell, seg_apell: segApell, correo, rol, estado,
                    contrasena, contrasena_actual: contrasenaActual,
                }),
            });
        } else {
            // Sin la persona no puede existir el usuario: primero se registra la
            // persona y, ya con su num confirmado, se crea el usuario ligado a ella.
            botonGuardar.textContent = "Guardando persona…";
            const { num_persona } = await peticionJson(URL_API_PERSONA, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ nombre_pila: nombrePila, prim_apell: primApell, seg_apell: segApell, correo }),
            });

            await esperar(ESPERA_ENTRE_PERSONA_Y_USUARIO_MS);

            botonGuardar.textContent = "Guardando usuario…";
            await peticionJson(URL_API_INSERT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ num_persona, rol, estado, contrasena }),
            });
        }

        cerrarModalUsuario();
        cargarKpis();
        cargarUsuarios();
    } catch (error) {
        console.error("Error al guardar el usuario:", error);
        mostrarToast("No se pudo guardar el usuario: " + error.message, "error");
    } finally {
        botonGuardar.disabled = false;
        botonGuardar.textContent = textoOriginal;
    }
}

function configurarModalUsuario() {
    const overlay = document.getElementById("usuarioModalOverlay");
    if (!overlay) return;

    document.getElementById("uCorreo")?.addEventListener("input", (e) => validarCampoCorreo(e.target));

    document.getElementById("uContrasena")?.addEventListener("input", (e) => {
        const mostrar = Boolean(numUsuarioEditando) && e.target.value.trim().length > 0;
        document.getElementById("filaContrasenaActual").classList.toggle("invoxa-oculto", !mostrar);
    });

    document.getElementById("btnAgregarUsuario")?.addEventListener("click", abrirModalAgregar);
    document.getElementById("usuarioCerrar")?.addEventListener("click", cerrarModalUsuario);
    document.getElementById("btnCancelarUsuario")?.addEventListener("click", cerrarModalUsuario);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cerrarModalUsuario();
    });

    document.getElementById("btnGuardarUsuario")?.addEventListener("click", guardarUsuario);
}

// Eventos

function configurarEventos() {
    document.getElementById("usuariosBuscar")?.addEventListener("input", aplicarBusqueda);
    document.getElementById("btnCargarMasUsuarios")?.addEventListener("click", cargarMasUsuarios);

    document.getElementById("usuariosTableBody")?.addEventListener("click", (e) => {
        const boton = e.target.closest(".invoxa-btn-accion");
        if (!boton) return;

        const accion = boton.dataset.accion;
        const codigo = boton.dataset.codigo;

        if (accion === "editar") {
            abrirModalEditar(codigo);
        }
    });
}
