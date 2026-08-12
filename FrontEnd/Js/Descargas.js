import { mostrarCargando, ocultarCargando } from "./Cargando.js";
import { mostrarToast } from "./Alertas.js";

// Descarga el archivo que devuelve `url` como blob y dispara el guardado
// con `nombreArchivo`. `mensajeSinArchivo` se muestra si el backend
// responde 404. Muestra el overlay de carga mientras dura la petición.
export async function descargarArchivo(url, nombreArchivo, mensajeSinArchivo) {
    try {
        // Dentro del try: si el overlay falla al montarse, la excepción cae en
        // el catch y el finally siempre lo oculta (antes quedaba atascado).
        mostrarCargando('Descargando…');
        const respuesta = await fetch(url, { credentials: 'include' });

        if (respuesta.status === 404) {
            const datos = await respuesta.json().catch(() => ({}));
            mostrarToast(datos.error || mensajeSinArchivo, 'error');
            return;
        }

        if (!respuesta.ok) {
            mostrarToast(`No se pudo descargar el archivo. Error: ${respuesta.status}`, 'error');
            return;
        }

        const blob = await respuesta.blob();
        const objectUrl = URL.createObjectURL(blob);
        const enlace = document.createElement("a");
        enlace.href = objectUrl;
        enlace.download = nombreArchivo;
        // Algunos navegadores ignoran el click de un <a download> que no está
        // adjunto al documento, así que se agrega y se retira enseguida.
        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();
        URL.revokeObjectURL(objectUrl);
    } catch (error) {
        console.error(`Error al descargar ${nombreArchivo}:`, error);
        mostrarToast(`No se pudo descargar el archivo: ${error.message}`, 'error');
    } finally {
        ocultarCargando();
    }
}
