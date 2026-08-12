import { Componentes } from "../../../Js/Servicios.js";
import { mostrarToast } from "../../../Js/Alertas.js";

const URL_API_LOGOUT = "http://localhost:8000/api/logout/";
// Misma ruta de login que usa Js/Main.js cuando no hay sesión activa.
const RUTA_LOGIN = "/Invoxa/FrontEnd/Components/login/login.html";

const URL_API_NOTIFICACIONES = "http://localhost:8000/api/notificaciones/";
const URL_API_NOTIFICACIONES_LEIDAS = "http://localhost:8000/api/notificaciones/leidas/";
const INTERVALO_POLLING_NOTIFICACIONES_MS = 45000;
// Solo estos dos tipos interrumpen con un toast: son los que exigen una acción
// manual (revisar un XML que no entró, atender una factura ya vencida).
const TIPOS_TOAST_CRITICO = ['XML_PEN', 'VENCE'];

const ICONOS_NOTIFICACION = {
    XML_PEN: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M3 7l9 6 9-6"></path></svg>',
    FACT_AUTO: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M3 7l9 6 9-6"></path></svg>',
    VENCE_PRONTO: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"></path><path d="M12 17h.01"></path><path d="M10.29 3.86l-8.18 14.18A1 1 0 0 0 3 19.5h18a1 1 0 0 0 .89-1.46L13.71 3.86a1 1 0 0 0-1.72 0Z"></path></svg>',
    VENCE: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3.5 2"></path></svg>',
    AUT: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l2.5 2.5L16 9.5"></path></svg>',
    REA: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path></svg>',
    PAG: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v7M9 11l3 3 3-3"></path></svg>',
    REPORTE: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v5h5"></path><path d="M6 3h8l5 5v13H6z"></path></svg>',
    DESCARGA: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"></path><path d="M7 10l5 5 5-5"></path><path d="M5 21h14"></path></svg>',
};

// Marca de agua del último num visto: evita repetir el toast de una crítica en
// cada vuelta del polling.
let ultimoMaxIdVisto = 0;

function formatearHaceTiempo(valor) {
    if (!valor) return "";
    // Mismo fix de zona horaria que usuarios.js: el backend manda TIMESTAMP sin
    // designador, así que se le agrega la Z para leerlo como UTC.
    const traeZonaHoraria = /[zZ]|[+-]\d{2}:?\d{2}$/.test(valor);
    const fecha = new Date(traeZonaHoraria ? valor : `${valor}Z`);
    if (Number.isNaN(fecha.getTime())) return "";
    const segundos = Math.floor((Date.now() - fecha.getTime()) / 1000);
    if (segundos < 60) return "hace unos segundos";
    const minutos = Math.floor(segundos / 60);
    if (minutos < 60) return `hace ${minutos} min`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `hace ${horas} h`;
    const dias = Math.floor(horas / 24);
    return `hace ${dias} d`;
}

function pintarBadgeNotificaciones(noLeidas) {
    const badge = document.getElementById('badgeNotificaciones');
    const contador = document.getElementById('notificacionesContador');
    if (badge) {
        badge.hidden = noLeidas === 0;
        badge.textContent = noLeidas;
    }
    if (contador) contador.textContent = `${noLeidas} nuevas`;
}

function pintarListaNotificaciones(lista) {
    const contenedor = document.getElementById('listaNotificaciones');
    if (!contenedor) return;

    contenedor.innerHTML = '';

    if (!lista || lista.length === 0) {
        const vacio = document.createElement('p');
        vacio.className = 'notificaciones-vacio';
        vacio.textContent = 'No hay notificaciones.';
        contenedor.appendChild(vacio);
        return;
    }

    // Se arma con createElement + textContent en vez de innerHTML: título y
    // descripción traen texto externo (nombre de proveedor, asunto del correo
    // de ingesta) y con plantilla se inyectaría como HTML. El único innerHTML
    // que queda es el del ícono, contenido fijo de ICONOS_NOTIFICACION.
    lista.forEach(n => {
        const item = document.createElement('div');
        item.className = `notificacion-item ${n.leida ? '' : 'notificacion-no-leida'}`;
        item.dataset.num = n.num;
        item.dataset.modulo = n.modulo;

        const icono = document.createElement('span');
        icono.className = 'notificacion-icono';
        icono.innerHTML = ICONOS_NOTIFICACION[n.tipo] || '';

        const info = document.createElement('div');
        info.className = 'notificacion-info';

        const titulo = document.createElement('span');
        titulo.className = 'notificacion-titulo-item';
        titulo.textContent = n.titulo;

        const descripcion = document.createElement('span');
        descripcion.className = 'notificacion-desc';
        descripcion.textContent = n.descripcion;

        const hora = document.createElement('span');
        hora.className = 'notificacion-hora';
        hora.textContent = formatearHaceTiempo(n.fecha);

        info.appendChild(titulo);
        info.appendChild(descripcion);
        info.appendChild(hora);
        item.appendChild(icono);
        item.appendChild(info);
        contenedor.appendChild(item);
    });
}

function dispararToastsCriticos(lista) {
    const nuevas = (lista || []).filter(n => n.num > ultimoMaxIdVisto && TIPOS_TOAST_CRITICO.includes(n.tipo));
    nuevas.forEach(n => mostrarToast(`${n.titulo}: ${n.descripcion}`, 'info'));
    if (lista && lista.length) {
        ultimoMaxIdVisto = Math.max(ultimoMaxIdVisto, ...lista.map(n => n.num));
    }
}

async function cargarNotificaciones({ conToasts = true } = {}) {
    try {
        const respuesta = await fetch(URL_API_NOTIFICACIONES, { credentials: 'include' });
        if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
        const datos = await respuesta.json();
        pintarBadgeNotificaciones(datos.no_leidas ?? 0);
        pintarListaNotificaciones(datos.notificaciones ?? []);
        if (conToasts) dispararToastsCriticos(datos.notificaciones ?? []);
    } catch (error) {
        console.error('Error al cargar notificaciones:', error);
    }
}

/** Refresco puntual del badge y la lista, para los módulos que disparan
 *  acciones que el backend notifica (autorizar, pagar, descargar, generar un
 *  reporte): sin esto el contador tarda hasta 45 s en enterarse.
 *
 *  Va sin toasts a propósito. Js/Servicios.js importa cada componente con
 *  cache-busting (`?v=timestamp`), así que este archivo se evalúa una segunda
 *  vez cuando facturas.js o reportes.js lo importan por una ruta sin ese
 *  parámetro: esa copia tiene su propia `ultimoMaxIdVisto` en 0 y volvería a
 *  anunciar como nuevas las críticas que el header ya mostró. El badge y la
 *  lista se pintan por getElementById, o sea sobre el mismo DOM, así que el
 *  refresco sí surte efecto venga de la copia que venga.
 *
 *  Nunca lanza: cargarNotificaciones atrapa sus propios errores. */
export async function refrescarNotificaciones() {
    await cargarNotificaciones({ conToasts: false });
}

/** Carga un módulo en #content y actualiza el título del header. Lo usan los
 *  dos accesos del panel de notificaciones (un ítem y "Ver todas"); el menú del
 *  perfil conserva su propio manejador porque además resuelve el destino desde
 *  el href. */
async function navegarAModulo(nombreDestino) {
    await Componentes({ nombre: nombreDestino, parent: 'content', url: `Components/${nombreDestino}` });
    const moduloHeader = document.querySelector('#h-modulo');
    if (moduloHeader) {
        moduloHeader.textContent = `Módulo de ${nombreDestino.charAt(0).toUpperCase() + nombreDestino.slice(1)}`;
    }
}

async function marcarNotificacionLeida(numNotificacion) {
    try {
        await fetch(URL_API_NOTIFICACIONES_LEIDAS, {
            method: 'PATCH',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(numNotificacion ? { num: numNotificacion } : {}),
        });
    } catch (error) {
        console.error('Error al marcar notificación(es) como leída(s):', error);
    }
}

function obtenerSesion() {
    const bruto = sessionStorage.getItem('invoxa_session');
    if (!bruto) return null;
    try {
        return JSON.parse(bruto);
    } catch {
        return null;
    }
}

function nombreCompleto(sesion) {
    return [sesion.nombre_pila, sesion.prim_apell].filter(Boolean).join(' ') || sesion.usuario || 'Usuario';
}

function pintarSesion(headerContainer, sesion) {
    if (!headerContainer || !sesion) return;

    const nombre = nombreCompleto(sesion);
    const rol = sesion.rol || '';
    const correo = sesion.correo || '';

    const nombreBoton = headerContainer.querySelector('.btn-perfil .perfil-nombre');
    const rolBoton = headerContainer.querySelector('.btn-perfil .perfil-rol');
    const nombreDropdown = headerContainer.querySelector('.info-nombre');
    const correoDropdown = headerContainer.querySelector('.info-correo');

    if (nombreBoton) nombreBoton.textContent = nombre;
    if (rolBoton) rolBoton.textContent = rol;
    if (nombreDropdown) nombreDropdown.textContent = nombre;
    if (correoDropdown) correoDropdown.textContent = correo;

    // El perfil fiscal (Configuraciones) es exclusivo del administrador: el
    // backend lo rechaza con 403 para los demás, así que no se ofrece en la UI.
    const enlaceConfiguracion = headerContainer.querySelector('#enlace-configuracion');
    if (enlaceConfiguracion) enlaceConfiguracion.hidden = sesion.rol_codigo !== 'ADM';
}

export const init = () => {
    const headerContainer = document.querySelector('.header-container');
    const btnPerfil = document.getElementById('btn-perfil-toggle');
    const dropdownPerfil = document.getElementById('dropdown-perfil');
    const btnCerrarSesion = document.getElementById('btn-cerrar-sesion');

    if (!btnPerfil || !dropdownPerfil) return;

    pintarSesion(headerContainer, obtenerSesion());

    window.addEventListener('invoxa:sesion-actualizada', (e) => {
        pintarSesion(headerContainer, e.detail);
    });

    const btnNotificaciones = document.getElementById('btn-notificaciones-toggle');
    const dropdownNotificaciones = document.getElementById('dropdown-notificaciones');

    if (btnNotificaciones && dropdownNotificaciones) {
        cargarNotificaciones();
        // El sondeo sigue corriendo con la pestaña en segundo plano a propósito:
        // así el badge ya está al día cuando el usuario regresa.
        setInterval(cargarNotificaciones, INTERVALO_POLLING_NOTIFICACIONES_MS);

        btnNotificaciones.addEventListener('click', async (e) => {
            e.stopPropagation();
            const abriendo = !dropdownNotificaciones.classList.contains('activo');
            dropdownNotificaciones.classList.toggle('activo');
            // Abrir el panel cuenta como leerlas: se marcan y se repinta para
            // que el resaltado de "no leída" desaparezca en el acto.
            if (abriendo) {
                await marcarNotificacionLeida(null);
                await cargarNotificaciones();
            }
        });

        document.getElementById('btnMarcarTodasLeidas')?.addEventListener('click', async (e) => {
            e.preventDefault();
            await marcarNotificacionLeida(null);
            await cargarNotificaciones();
        });

        document.getElementById('listaNotificaciones')?.addEventListener('click', async (e) => {
            const item = e.target.closest('.notificacion-item');
            if (!item) return;

            const numNotificacion = item.dataset.num;
            const modulo = item.dataset.modulo;
            await marcarNotificacionLeida(numNotificacion);

            // 'pendientes' no es un componente propio: es la vista de XML
            // pendientes dentro de facturas, que lee esta misma bandera de
            // sessionStorage cuando la abre el sidemenu.
            const nombreDestino = modulo === 'pendientes' ? 'facturas' : modulo;
            if (modulo === 'pendientes') {
                sessionStorage.setItem('invoxa_facturas_vista_inicial', 'pendientes');
            }

            try {
                await navegarAModulo(nombreDestino);
                dropdownNotificaciones.classList.remove('activo');
            } catch (err) {
                console.error('Error al navegar desde una notificación:', err);
            }
        });

        // "Ver todas" queda fuera del alcance de enlacesNavegacion (ese selector
        // solo recorre el dropdown del perfil), así que lleva su propio manejador.
        document.getElementById('btnVerTodas')?.addEventListener('click', async (e) => {
            e.preventDefault();
            try {
                await navegarAModulo('historial');
                dropdownNotificaciones.classList.remove('activo');
            } catch (err) {
                console.error('Error al cargar el historial desde las notificaciones:', err);
            }
        });

        document.addEventListener('click', (e) => {
            if (!dropdownNotificaciones.contains(e.target) && !btnNotificaciones.contains(e.target)) {
                dropdownNotificaciones.classList.remove('activo');
            }
        });
    }

    if (btnCerrarSesion) {
        // El botón es un <a href> hacia el login: se intercepta la navegación
        // para alcanzar a cerrar la sesión en el servidor (la cookie se borra
        // ahí, no aquí) y recién después limpiar el storage y navegar.
        btnCerrarSesion.addEventListener('click', async (e) => {
            e.preventDefault();
            const destino = btnCerrarSesion.getAttribute('href') || RUTA_LOGIN;

            try {
                await fetch(URL_API_LOGOUT, { method: 'POST', credentials: 'include' });
            } catch (error) {
                // Si el servidor no responde igual se cierra la sesión local:
                // dejar al usuario dentro sería peor que una cookie huérfana.
                console.error('Error al cerrar sesión en el servidor:', error);
            }

            sessionStorage.removeItem('invoxa_session');
            window.location.replace(destino);
        });
    }

    btnPerfil.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdownPerfil.classList.toggle('activo');
    });

    document.addEventListener('click', (e) => {
        if (!dropdownPerfil.contains(e.target) && !btnPerfil.contains(e.target)) {
            dropdownPerfil.classList.remove('activo');
        }
    });

    const enlacesNavegacion = dropdownPerfil.querySelectorAll('.dropdown-item:not(.logout)');
    
    enlacesNavegacion.forEach(enlace => {
        enlace.addEventListener('click', async (e) => {
            e.preventDefault();

            // Extrae el identificador limpio, ej. "perfil" o "configuracion"
            const nombreDestino = enlace.getAttribute('href').replace('#', '');

            // Construye la ruta asumiendo que las carpetas se llaman igual que el destino
            const ruta = {
                nombre: nombreDestino,
                parent: "content", 
                url: `Components/${nombreDestino}` 
            };

            try {
                await Componentes(ruta);

                const modulo = document.querySelector("#h-modulo");
                if (modulo) {
                    modulo.textContent = `Módulo de ${nombreDestino.charAt(0).toUpperCase() + nombreDestino.slice(1)}`;
                }

                dropdownPerfil.classList.remove('activo');

            } catch (err) {
                console.error("Error al cargar componente desde el header:", ruta.url, err);
            }
        });
    });
};