import { mostrarToast } from "../../../Js/Alertas.js";
import { mensajeErrorSeguro } from "../../../Js/Errores.js";

const URL_API_CONFIGURACION = "http://localhost:8000/api/configuracion/";

// Último renglón de configuración que devolvió el servidor. Sirve de referencia
// para saber qué campos cambió realmente el usuario y mandar solo esos en el PATCH.
let configuracionActual = null;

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

// Normaliza a texto lo que viene del servidor para poder compararlo contra el
// value de un input (que siempre es string). null/undefined quedan como "".
function comoTexto(valor) {
    return valor === null || valor === undefined ? "" : String(valor);
}

// Tarjeta izquierda: es solo display, se repinta con los datos vigentes.
function pintarTarjeta(configuracion) {
    const tarjeta = document.querySelector(".perfil-tarjeta");
    if (!tarjeta) return;

    const tituloRazonSocial = tarjeta.querySelector(".perfil-nombre");
    const tituloRfc = tarjeta.querySelector(".perfil-rol");
    if (tituloRazonSocial) tituloRazonSocial.textContent = configuracion.razon_social || "Razón social";
    if (tituloRfc) tituloRfc.textContent = configuracion.rfc || "";
}

function pintarFormularios(configuracion) {
    const campos = {
        "config-razon-social": configuracion.razon_social,
        "config-rfc": configuracion.rfc,
        "config-celular": configuracion.celular,
        "config-correo": configuracion.correo,
        "config-moneda": configuracion.moneda,
        "config-plazo": configuracion.plazo_pago_dias,
        "config-corte": configuracion.dia_corte,
        "config-antiguedad": configuracion.max_antiguedad_dias,
    };

    Object.entries(campos).forEach(([id, valor]) => {
        const campo = document.getElementById(id);
        if (campo) campo.value = comoTexto(valor);
    });
}

// Devuelve el texto del input solo si difiere de lo guardado; si no cambió
// (o el input no existe) devuelve undefined para dejarlo fuera del PATCH.
function textoCambiado(id, valorGuardado) {
    const campo = document.getElementById(id);
    if (!campo) return undefined;

    const texto = campo.value.trim();
    if (texto === comoTexto(valorGuardado).trim()) return undefined;

    return texto;
}

// Igual que textoCambiado pero para los campos numéricos de "Tiempos de pago".
// Un input vacío se trata como "no lo tocó" y no se manda: así el día de corte
// que el sistema resuelve automáticamente no se congela en un valor fijo.
// Lanza Error si el usuario escribió algo que no es un entero válido.
function enteroCambiado(id, valorGuardado, etiqueta) {
    const campo = document.getElementById(id);
    if (!campo) return undefined;

    const texto = campo.value.trim();
    if (texto === "") return undefined;

    const numero = Number(texto);
    if (!Number.isInteger(numero)) {
        throw new Error(`El campo "${etiqueta}" debe ser un número entero.`);
    }

    if (numero === Number(valorGuardado)) return undefined;

    return numero;
}

// Arma el cuerpo del PATCH descartando las claves sin cambios.
function soloCambios(candidatos) {
    const cambios = {};
    Object.entries(candidatos).forEach(([clave, valor]) => {
        if (valor !== undefined) cambios[clave] = valor;
    });
    return cambios;
}

async function guardarCambios(cambios) {
    const configuracion = await peticionJson(URL_API_CONFIGURACION, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cambios),
    });

    configuracionActual = configuracion;
    pintarTarjeta(configuracion);
    return configuracion;
}

function configurarFormularioFiscal() {
    const formulario = document.getElementById("form-fiscal");
    if (!formulario) return;

    formulario.addEventListener("submit", async (e) => {
        e.preventDefault();

        if (!configuracionActual) {
            mostrarToast("Todavía no se cargó la configuración del sistema.", "error");
            return;
        }

        const cambios = soloCambios({
            razon_social: textoCambiado("config-razon-social", configuracionActual.razon_social),
            rfc: textoCambiado("config-rfc", configuracionActual.rfc),
            celular: textoCambiado("config-celular", configuracionActual.celular),
            correo: textoCambiado("config-correo", configuracionActual.correo),
            moneda: textoCambiado("config-moneda", configuracionActual.moneda),
        });

        if (Object.keys(cambios).length === 0) {
            mostrarToast("No hay cambios que guardar en el perfil fiscal.", "info");
            return;
        }

        try {
            await guardarCambios(cambios);
            mostrarToast("Perfil fiscal actualizado correctamente.", "exito");
        } catch (error) {
            console.error("Error al actualizar el perfil fiscal:", error);
            mostrarToast("No se pudo actualizar el perfil fiscal: " + error.message, "error");
        }
    });
}

function configurarFormularioTiempos() {
    const formulario = document.getElementById("form-tiempos");
    if (!formulario) return;

    formulario.addEventListener("submit", async (e) => {
        e.preventDefault();

        if (!configuracionActual) {
            mostrarToast("Todavía no se cargó la configuración del sistema.", "error");
            return;
        }

        let cambios;
        try {
            cambios = soloCambios({
                plazo_pago_dias: enteroCambiado("config-plazo", configuracionActual.plazo_pago_dias, "Plazo de pago"),
                dia_corte: enteroCambiado("config-corte", configuracionActual.dia_corte, "Día de corte"),
                max_antiguedad_dias: enteroCambiado("config-antiguedad", configuracionActual.max_antiguedad_dias, "Máxima antigüedad"),
            });
        } catch (error) {
            mostrarToast(error.message, "error");
            return;
        }

        if (Object.keys(cambios).length === 0) {
            mostrarToast("No hay cambios que guardar en los tiempos de pago.", "info");
            return;
        }

        try {
            await guardarCambios(cambios);
            mostrarToast("Tiempos de pago actualizados correctamente.", "exito");
        } catch (error) {
            console.error("Error al actualizar los tiempos de pago:", error);
            mostrarToast("No se pudieron actualizar los tiempos de pago: " + error.message, "error");
        }
    });
}

async function cargarConfiguracion() {
    try {
        configuracionActual = await peticionJson(URL_API_CONFIGURACION);
        pintarTarjeta(configuracionActual);
        pintarFormularios(configuracionActual);
    } catch (error) {
        console.error("Error al cargar la configuración del sistema:", error);
        mostrarToast("No se pudo cargar la configuración del sistema: " + error.message, "error");
    }
}

export function init() {
    configurarFormularioFiscal();
    configurarFormularioTiempos();
    cargarConfiguracion();
}
