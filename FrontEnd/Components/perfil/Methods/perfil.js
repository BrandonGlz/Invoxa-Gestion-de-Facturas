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
            alert('Completa nombre, ambos apellidos y correo antes de guardar.');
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
            alert('Datos personales actualizados correctamente.');
        } catch (error) {
            console.error('Error al actualizar datos personales:', error);
            alert('No se pudieron guardar los cambios: ' + error.message);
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
            alert('Captura tu contraseña actual y la nueva contraseña.');
            return;
        }

        if (!REGEX_CONTRASENA.test(contrasenaNueva)) {
            alert('La nueva contraseña debe tener entre 8 y 20 caracteres, con al menos una mayúscula y un número.');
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
            alert('Contraseña actualizada correctamente.');
        } catch (error) {
            console.error('Error al actualizar la contraseña:', error);
            alert('No se pudo actualizar la contraseña: ' + error.message);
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
