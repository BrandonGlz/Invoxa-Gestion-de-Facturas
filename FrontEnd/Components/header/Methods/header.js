import { Componentes } from "../../../Js/Servicios.js";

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

    if (btnCerrarSesion) {
        btnCerrarSesion.addEventListener('click', () => {
            sessionStorage.removeItem('invoxa_session');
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