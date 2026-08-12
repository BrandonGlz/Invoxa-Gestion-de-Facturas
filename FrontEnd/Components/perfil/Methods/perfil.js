import { mostrarToast } from "../../../Js/Alertas.js";
import { mensajeErrorSeguro } from "../../../Js/Errores.js";

const URL_API_PERFIL = (numUsuario) => `http://localhost:8000/api/perfil/${numUsuario}/`;
const URL_API_PERFIL_CONTRASENA = (numUsuario) => `http://localhost:8000/api/perfil/${numUsuario}/contrasena/`;

const REGEX_CONTRASENA = /^(?=.*[A-Z])(?=.*\d).{8,20}$/;

function obtenerSesion() {
    const bruto = sessionStorage.getItem('invoxa_session');
    if (!bruto) return null;
    try {
        return JSON.parse(bruto);
    } catch {
        return null;
    }
}

function guardarSesion(sesion) {
    sessionStorage.setItem('invoxa_session', JSON.stringify(sesion));
    window.dispatchEvent(new CustomEvent('invoxa:sesion-actualizada', { detail: sesion }));
}

function nombreCompleto(sesion) {
    return [sesion.nombre_pila, sesion.prim_apell, sesion.seg_apell].filter(Boolean).join(' ') || sesion.usuario || 'Usuario';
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

function pintarTarjeta(sesion) {
    const tarjeta = document.querySelector('.perfil-tarjeta');
    if (!tarjeta) return;

    const tituloNombre = tarjeta.querySelector('.perfil-nombre');
    const tituloRol = tarjeta.querySelector('.perfil-rol');
    if (tituloNombre) tituloNombre.textContent = nombreCompleto(sesion);
    if (tituloRol) tituloRol.textContent = sesion.rol || '';
}

function pintarFormularioInfo(sesion) {
    const campoNombre = document.getElementById('perfil-nombre-input');
    const campoApellidoPaterno = document.getElementById('perfil-apellido-paterno');
    const campoApellidoMaterno = document.getElementById('perfil-apellido-materno');
    const campoCorreo = document.getElementById('perfil-correo');

    if (campoNombre) campoNombre.value = sesion.nombre_pila || '';
    if (campoApellidoPaterno) campoApellidoPaterno.value = sesion.prim_apell || '';
    if (campoApellidoMaterno) campoApellidoMaterno.value = sesion.seg_apell || '';
    if (campoCorreo) campoCorreo.value = sesion.correo || '';
}

function configurarFormularioInfo(sesion) {
    const formulario = document.getElementById('form-info');
    if (!formulario) return;

    formulario.addEventListener('submit', async (e) => {
        e.preventDefault();

        const nombrePila = document.getElementById('perfil-nombre-input').value.trim();
        const primApell = document.getElementById('perfil-apellido-paterno').value.trim();
        const segApell = document.getElementById('perfil-apellido-materno').value.trim();
        const correo = document.getElementById('perfil-correo').value.trim();

        if (!nombrePila || !primApell || !segApell || !correo) {
            mostrarToast('Completa nombre, ambos apellidos y correo antes de guardar.', 'error');
            return;
        }

        try {
            const perfilActualizado = await peticionJson(URL_API_PERFIL(sesion.num), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nombre_pila: nombrePila,
                    prim_apell: primApell,
                    seg_apell: segApell,
                    correo: correo,
                }),
            });

            const sesionNueva = { ...sesion, ...perfilActualizado };
            guardarSesion(sesionNueva);
            pintarTarjeta(sesionNueva);
            mostrarToast('Datos personales actualizados correctamente.', 'exito');
        } catch (error) {
            console.error('Error al actualizar datos personales:', error);
            mostrarToast('No se pudieron guardar los cambios: ' + error.message, 'error');
        }
    });
}

function configurarOjoContrasena() {
    const boton = document.querySelector('.perfil-ojo');
    const campo = document.getElementById('perfil-password-actual');
    if (!boton || !campo) return;

    boton.addEventListener('click', () => {
        campo.type = campo.type === 'password' ? 'text' : 'password';
    });
}

function configurarFormularioSeguridad(sesion) {
    const formulario = document.getElementById('form-seguridad');
    if (!formulario) return;

    const campoActual = document.getElementById('perfil-password-actual');
    const campoNueva = document.getElementById('perfil-password-nueva');

    if (campoActual) campoActual.value = '';

    formulario.addEventListener('submit', async (e) => {
        e.preventDefault();

        const contrasenaActual = campoActual.value;
        const contrasenaNueva = campoNueva.value;

        if (!contrasenaActual || !contrasenaNueva) {
            mostrarToast('Captura tu contraseña actual y la nueva contraseña.', 'error');
            return;
        }

        if (!REGEX_CONTRASENA.test(contrasenaNueva)) {
            mostrarToast('La nueva contraseña debe tener entre 8 y 20 caracteres, con al menos una mayúscula y un número.', 'error');
            return;
        }

        try {
            await peticionJson(URL_API_PERFIL_CONTRASENA(sesion.num), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contrasena_actual: contrasenaActual,
                    contrasena_nueva: contrasenaNueva,
                }),
            });

            campoActual.value = '';
            campoNueva.value = '';
            mostrarToast('Contraseña actualizada correctamente.', 'exito');
        } catch (error) {
            console.error('Error al actualizar la contraseña:', error);
            mostrarToast('No se pudo actualizar la contraseña: ' + error.message, 'error');
        }
    });
}

export function init() {
    const sesion = obtenerSesion();
    if (!sesion) return;

    pintarTarjeta(sesion);
    pintarFormularioInfo(sesion);
    configurarFormularioInfo(sesion);
    configurarOjoContrasena();
    configurarFormularioSeguridad(sesion);
}
