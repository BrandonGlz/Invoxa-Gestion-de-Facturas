// Portado de OldFrontEnd/Components/header/{header.html,Methods/header.js}.
// Conserva: datos del usuario desde la sesión, logout bilateral, campana de
// notificaciones con polling cada 45s, badge de no leídas, marcado masivo al
// abrir el panel, toast solo para tipos nuevos XML_PEN/VENCE, navegación al
// hacer clic en una notificación, y el ocultamiento de "Configuraciones"
// para no-ADM.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useSesion } from '../hooks/useSesion.js';
import { obtener, enviar, parchar } from '../servicios/api.js';
import { Endpoints } from '../servicios/endpoints.js';
import { mostrarToast } from '../componentes/Toast.jsx';
import { INTERVALO_POLLING_NOTIFICACIONES_MS } from '../config/entorno.js';
import { useRefrescoNotificaciones } from '../contextos/RefrescoContexto.js';
import IconoNotificacion from './IconoNotificacion.jsx';
import {
    iconoCerrarSesion,
    iconoPerfilHeader,
    logoInvoxaHeader,
    iconoMiPerfil,
    iconoNotificaciones,
} from '@/assets/iconos/header/index.js';
import { iconoConfiguracion } from '@/assets/iconos/comunes/index.js';
import { imagenFotoPerfil } from '@/assets/imagenes/index.js';
import './Header.css';

// Solo estos dos tipos interrumpen con un toast: son los que exigen una
// acción manual (revisar un XML que no entró, atender una factura vencida).
const TIPOS_TOAST_CRITICO = ['XML_PEN', 'VENCE'];

function formatearHaceTiempo(valor) {
    if (!valor) return '';
    // El backend manda TIMESTAMP sin designador de zona: se agrega la Z para
    // leerlo como UTC (mismo fix que usuarios.js/historial.js del original).
    const traeZonaHoraria = /[zZ]|[+-]\d{2}:?\d{2}$/.test(valor);
    const fecha = new Date(traeZonaHoraria ? valor : `${valor}Z`);
    if (Number.isNaN(fecha.getTime())) return '';
    const segundos = Math.floor((Date.now() - fecha.getTime()) / 1000);
    if (segundos < 60) return 'hace unos segundos';
    const minutos = Math.floor(segundos / 60);
    if (minutos < 60) return `hace ${minutos} min`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `hace ${horas} h`;
    const dias = Math.floor(horas / 24);
    return `hace ${dias} d`;
}

function nombreCompleto(sesion) {
    return [sesion.nombre_pila, sesion.prim_apell].filter(Boolean).join(' ') || sesion.usuario || 'Usuario';
}

// 'pendientes' no es una ruta propia: es la vista de XML pendientes dentro de
// facturas (ver querystring ?vista=pendientes que consume paginas/facturas).
function rutaDeModulo(modulo) {
    return modulo === 'pendientes' ? '/facturas?vista=pendientes' : `/${modulo}`;
}

export default function Header() {
    const { sesion, cerrarSesion } = useSesion();
    const navigate = useNavigate();

    const [perfilAbierto, setPerfilAbierto] = useState(false);
    const [notificacionesAbiertas, setNotificacionesAbiertas] = useState(false);
    const [notificaciones, setNotificaciones] = useState([]);
    const [noLeidas, setNoLeidas] = useState(0);

    const ultimoMaxIdVisto = useRef(0);
    const perfilRef = useRef(null);
    const notificacionesRef = useRef(null);

    // Señal de refresco inmediato (ver contextos/RefrescoContexto.js): páginas
    // como facturas o reportes la disparan tras una acción que genera una
    // notificación nueva, para no esperar los 45s del sondeo de abajo.
    const señalRefresco = useRefrescoNotificaciones();

    const cargarNotificaciones = useCallback(async ({ conToasts = true } = {}) => {
        try {
            const datos = await obtener(Endpoints.notificaciones);
            const lista = datos.notificaciones ?? [];
            setNoLeidas(datos.no_leidas ?? 0);
            setNotificaciones(lista);

            if (conToasts) {
                const nuevas = lista.filter(
                    (n) => n.num > ultimoMaxIdVisto.current && TIPOS_TOAST_CRITICO.includes(n.tipo),
                );
                nuevas.forEach((n) => mostrarToast(`${n.titulo}: ${n.descripcion}`, 'info'));
            }
            if (lista.length) {
                ultimoMaxIdVisto.current = Math.max(ultimoMaxIdVisto.current, ...lista.map((n) => n.num));
            }
        } catch (error) {
            console.error('Error al cargar notificaciones:', error);
        }
    }, []);

    // Polling cada 45s, reiniciado cuando llega una señal de refresco (así el
    // siguiente sondeo automático no duplica la consulta que se acaba de
    // hacer). Se limpia en el cleanup del efecto porque React.StrictMode monta
    // los componentes dos veces en desarrollo, y sin esto quedarían dos
    // intervalos corriendo en paralelo.
    useEffect(() => {
        cargarNotificaciones();
        const intervalo = setInterval(() => cargarNotificaciones(), INTERVALO_POLLING_NOTIFICACIONES_MS);
        return () => clearInterval(intervalo);
    }, [cargarNotificaciones, señalRefresco]);

    // Cierra los dos dropdowns al hacer clic fuera de ellos.
    useEffect(() => {
        function alHacerClicFuera(e) {
            if (perfilRef.current && !perfilRef.current.contains(e.target)) setPerfilAbierto(false);
            if (notificacionesRef.current && !notificacionesRef.current.contains(e.target)) {
                setNotificacionesAbiertas(false);
            }
        }
        document.addEventListener('click', alHacerClicFuera);
        return () => document.removeEventListener('click', alHacerClicFuera);
    }, []);

    async function marcarLeida(numNotificacion) {
        try {
            await parchar(Endpoints.notificacionesLeidas, numNotificacion ? { num: numNotificacion } : {});
        } catch (error) {
            console.error('Error al marcar notificación(es) como leída(s):', error);
        }
    }

    async function alAbrirNotificaciones() {
        const abriendo = !notificacionesAbiertas;
        setNotificacionesAbiertas(abriendo);
        // Abrir el panel cuenta como leerlas: se marcan y se repinta para que
        // el resaltado de "no leída" desaparezca en el acto.
        if (abriendo) {
            await marcarLeida(null);
            await cargarNotificaciones({ conToasts: false });
        }
    }

    async function alClicNotificacion(n) {
        await marcarLeida(n.num);
        setNotificacionesAbiertas(false);
        navigate(rutaDeModulo(n.modulo));
    }

    async function alMarcarTodasLeidas(e) {
        e.preventDefault();
        await marcarLeida(null);
        await cargarNotificaciones({ conToasts: false });
    }

    async function alCerrarSesion(e) {
        e.preventDefault();
        try {
            // El logout es bilateral: primero se invalida la sesión en el
            // servidor (la cookie se borra ahí, no aquí), recién después se
            // limpia el estado local y se navega.
            await enviar(Endpoints.logout, {});
        } catch (error) {
            // Si el servidor no responde igual se cierra la sesión local:
            // dejar al usuario dentro sería peor que una cookie huérfana.
            console.error('Error al cerrar sesión en el servidor:', error);
        }
        cerrarSesion();
        navigate('/login', { replace: true });
    }

    if (!sesion) return null;

    const nombre = nombreCompleto(sesion);
    const puedeVerConfiguracion = sesion.rol_codigo === 'ADM';

    return (
        <div className="header-container" id="header">
            <div className="header-left">
                <img src={logoInvoxaHeader} alt="header" className="img" />
            </div>

            <div className="header-right">
                <div className="notificaciones-container" ref={notificacionesRef}>
                    <button
                        type="button"
                        className="btn-notificacion"
                        onClick={(e) => { e.stopPropagation(); alAbrirNotificaciones(); }}
                    >
                        <img src={iconoNotificaciones} alt="Notificaciones" className="icono-notificacion" />
                        {noLeidas > 0 && (
                            <span className="invoxa-badge-contador invoxa-badge-notificaciones">{noLeidas}</span>
                        )}
                    </button>

                    <div className={`dropdown-notificaciones${notificacionesAbiertas ? ' activo' : ''}`}>
                        <div className="dropdown-header dropdown-header-notificaciones">
                            <span className="notificaciones-titulo">Notificaciones</span>
                            <span className="notificaciones-contador">{noLeidas} nuevas</span>
                        </div>
                        <hr />
                        <div className="dropdown-body dropdown-body-notificaciones">
                            {notificaciones.length === 0 ? (
                                <p className="notificaciones-vacio">No hay notificaciones.</p>
                            ) : (
                                notificaciones.map((n) => (
                                    <div
                                        key={n.num}
                                        className={`notificacion-item${n.leida ? '' : ' notificacion-no-leida'}`}
                                        onClick={() => alClicNotificacion(n)}
                                    >
                                        <span className="notificacion-icono">
                                            <IconoNotificacion tipo={n.tipo} />
                                        </span>
                                        <div className="notificacion-info">
                                            <span className="notificacion-titulo-item">{n.titulo}</span>
                                            <span className="notificacion-desc">{n.descripcion}</span>
                                            <span className="notificacion-hora">{formatearHaceTiempo(n.fecha)}</span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                        <hr />
                        <div className="dropdown-footer dropdown-footer-notificaciones">
                            <button type="button" className="notificaciones-link" onClick={alMarcarTodasLeidas}>
                                Marcar todas como leídas
                            </button>
                            <Link
                                to="/historial"
                                className="notificaciones-link"
                                onClick={() => setNotificacionesAbiertas(false)}
                            >
                                Ver todas
                            </Link>
                        </div>
                    </div>
                </div>

                <div className="perfil-container" ref={perfilRef}>
                    <button
                        type="button"
                        className="btn-perfil"
                        onClick={(e) => { e.stopPropagation(); setPerfilAbierto((abierto) => !abierto); }}
                    >
                        <img src={iconoPerfilHeader} alt="perfil" className="icono-perfil" />
                        <div className="perfil-textos">
                            <span className="perfil-nombre">{nombre}</span>
                            <span className="perfil-rol">{sesion.rol || ''}</span>
                        </div>
                        <span className="icono-flecha">▼</span>
                    </button>

                    <div className={`dropdown-perfil${perfilAbierto ? ' activo' : ''}`}>
                        <div className="dropdown-header">
                            <img src={imagenFotoPerfil} alt="avatar" className="avatar-placeholder" />
                            <div className="dropdown-info">
                                <span className="info-nombre">{nombre}</span>
                                <span className="info-correo">{sesion.correo || ''}</span>
                            </div>
                        </div>
                        <hr />
                        <div className="dropdown-body">
                            <Link to="/perfil" className="dropdown-item" onClick={() => setPerfilAbierto(false)}>
                                <img src={iconoMiPerfil} alt="Mi perfil" className="icono-dropdown" />
                                <span>Mi perfil</span>
                            </Link>
                            {/* El perfil fiscal (Configuraciones) es exclusivo del administrador:
                                el backend lo rechaza con 403 para los demás, así que no se
                                renderiza para el resto (antes se ocultaba con [hidden]). */}
                            {puedeVerConfiguracion && (
                                <Link
                                    to="/configuracion"
                                    className="dropdown-item"
                                    onClick={() => setPerfilAbierto(false)}
                                >
                                    <img src={iconoConfiguracion} alt="Configuraciones" className="icono-dropdown" />
                                    <span>Configuraciones</span>
                                </Link>
                            )}
                        </div>
                        <hr />
                        <div className="dropdown-footer">
                            <a href="/login" className="dropdown-item logout" onClick={alCerrarSesion}>
                                <img src={iconoCerrarSesion} alt="Cerrar sesión" className="icono-dropdown" />
                                <span>Cerrar sesión</span>
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
