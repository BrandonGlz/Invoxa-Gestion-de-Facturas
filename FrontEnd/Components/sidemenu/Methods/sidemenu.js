import { Componentes } from "../../../Js/Servicios.js";
//import { nombreMetodo } from "../../dashboard/Methods/dashboard.js";

const rutas = [
    { nombre: "dashboard", parent: "content", url: "Components/dashboard", },//init: nombreMetodoImportado
    { nombre: "facturas", parent: "content", url: "Components/facturas", },
    { nombre: "reportes", parent: "content", url: "Components/reportes", },
    { nombre: "proveedores", parent: "content", url: "Components/proveedores", },
    { nombre: "usuarios", parent: "content", url: "Components/usuarios", },
    { nombre: "historial", parent: "content", url: "Components/historial", },
    { nombre: "configuracion", parent: "content", url: "Components/configuracion", }
];

const sideMenu = document.getElementById("sidemenu");

const URL_API_XML_PENDIENTES = "http://localhost:8000/api/facturas/xml-pendientes/";

// Puebla el badge de PENDIENTES al arrancar la app, sin esperar a que el
// usuario navegue dentro de Facturas — facturas.js vuelve a refrescarlo con
// datos más recientes en cuanto se visita esa vista.
async function actualizarBadgePendientes() {
    const badge = document.getElementById("badgePendientesXml");
    if (!badge) return;

    try {
        const respuesta = await fetch(URL_API_XML_PENDIENTES, { credentials: 'include' });

        if (!respuesta.ok) {
            throw new Error("La API respondió con error: " + respuesta.status);
        }

        const datos = await respuesta.json();
        const cantidad = Array.isArray(datos) ? datos.length : 0;

        badge.hidden = cantidad === 0;
        badge.textContent = cantidad;
    } catch (error) {
        // Un fallo aquí solo deja el badge como estaba (oculto): la navegación
        // del sidemenu debe seguir funcionando aunque la API no responda.
        console.error("Error al cargar el contador de XML pendientes:", error);
    }
}

// Código de rol de la sesión activa ('ADM' | 'GGL' | 'GDA' | 'CPP').
// Solo sirve para no ofrecer en la UI lo que el backend va a rechazar:
// la seguridad real vive en el servidor, no aquí.
function obtenerRolActual() {
    try {
        const sesion = JSON.parse(sessionStorage.getItem('invoxa_session') || '{}');
        return sesion.rol_codigo || null;
    } catch {
        return null;
    }
}

function aplicarVisibilidadPorRol() {
    const rol = obtenerRolActual();

    // Usuarios es exclusivo del administrador.
    const btnUsuarios = sideMenu.querySelector('button[contenido="usuarios"]');
    if (btnUsuarios) btnUsuarios.hidden = rol !== 'ADM';

    // Cuentas por pagar no ve proveedores ni la auditoría de movimientos.
    const ocultarParaCpp = rol === 'CPP';
    const btnProveedores = sideMenu.querySelector('button[contenido="proveedores"]');
    if (btnProveedores) btnProveedores.hidden = ocultarParaCpp;
    const btnHistorial = sideMenu.querySelector('button[contenido="historial"]');
    if (btnHistorial) btnHistorial.hidden = ocultarParaCpp;

    // "Pendientes" (atender facturas excluidas): solo ADM/GGL.
    const puedeVerPendientes = rol === 'ADM' || rol === 'GGL';
    const subitemPendientes = sideMenu.querySelector('.sidemenu-subitem[data-vista="pendientes"]');
    if (subitemPendientes) subitemPendientes.hidden = !puedeVerPendientes;

    // Sin sub-items visibles el submenú de Facturas queda vacío, así que la
    // flecha que lo despliega tampoco tiene nada que mostrar.
    const btnExpandirFacturas = document.getElementById("btnExpandirFacturas");
    if (btnExpandirFacturas) btnExpandirFacturas.hidden = !puedeVerPendientes;
}

if (sideMenu) {
    aplicarVisibilidadPorRol();
    actualizarBadgePendientes();

    sideMenu.addEventListener("click", async (e) => {
        // La flecha de "Facturas" solo expande/colapsa su submenú, no navega.
        const btnExpandir = e.target.closest(".sidemenu-btn-expandir");
        if (btnExpandir) {
            const submenu = document.getElementById("submenuFacturas");
            if (submenu) {
                const yaExpandido = !submenu.hidden;
                submenu.hidden = yaExpandido;
                btnExpandir.setAttribute("aria-expanded", String(!yaExpandido));
            }
            return;
        }

        const btn = e.target.closest("button");

        if (!btn || !btn.hasAttribute("contenido")) return;

        const nombre = btn.getAttribute("contenido");
        const ruta = rutas.find(r => r.nombre === nombre);

        if (!ruta) return;

        // Si el botón clickeado trae data-vista="pendientes" (sub-item del
        // submenú de Facturas), se lo avisamos a facturas.js vía
        // sessionStorage para que abra esa vista directo tras iniciar —
        // Componentes() no espera el import() del módulo, así que no se
        // puede llamar nada de forma confiable justo después de aquí.
        const vista = btn.getAttribute("data-vista");
        if (vista === "pendientes") {
            sessionStorage.setItem("invoxa_facturas_vista_inicial", "pendientes");
        } else {
            sessionStorage.removeItem("invoxa_facturas_vista_inicial");
        }

        // Marca boton como la pestaña activa y desmarca los demas
        sideMenu.querySelectorAll("button[contenido]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");

        try {
            // El submenú de Facturas se sincroniza con la navegación: el botón
            // principal de "FACTURAS" siempre lo abre (sin importar si el usuario lo
            // había cerrado manualmente antes); cualquier módulo ajeno lo cierra.
            const submenuFacturas = document.getElementById("submenuFacturas");
            const btnExpandirFacturas = document.getElementById("btnExpandirFacturas");
            if (submenuFacturas && btnExpandirFacturas) {
                if (nombre === "facturas" && vista !== "pendientes") {
                    submenuFacturas.hidden = false;
                    btnExpandirFacturas.setAttribute("aria-expanded", "true");
                } else if (nombre !== "facturas") {
                    submenuFacturas.hidden = true;
                    btnExpandirFacturas.setAttribute("aria-expanded", "false");
                }
            }

            await Componentes(ruta);

            if (typeof ruta.init === "function") await ruta.init();
            if (typeof ruta.toggle === "function") ruta.toggle();

            const modulo = document.querySelector("#h-modulo");
            if (modulo) {
                modulo.textContent = `Módulo de ${nombre.charAt(0).toUpperCase() + nombre.slice(1)}`;
            }

        } catch (err) {
            console.error(err);
        }
    });

    // Marca Dashboard como activo al cargar, ya que es la vista que abre por defecto
    const btnInicial = sideMenu.querySelector('button[contenido="dashboard"]');
    if (btnInicial) btnInicial.classList.add("active");
}
