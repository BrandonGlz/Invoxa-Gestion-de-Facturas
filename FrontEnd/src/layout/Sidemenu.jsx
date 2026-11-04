// Portado de OldFrontEnd/Components/sidemenu/{sidemenu.html,Methods/sidemenu.js}.
// Conserva: navegación (ahora con react-router en vez de Componentes()), el
// badge de XML pendientes, los submenús expandibles de Facturas/Proveedores,
// y el ocultamiento por rol (usuarios solo ADM; proveedores/historial/
// pendientes ocultos para CPP).
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useRol } from '../hooks/useRol.js';
import { obtener } from '../servicios/api.js';
import { Endpoints } from '../servicios/endpoints.js';
import { useRefrescoPendientes } from '../contextos/RefrescoContexto.js';
import {
    iconoDashboard,
    iconoFacturas,
    iconoHistorial,
    iconoPendientes,
    iconoProveedores,
    iconoSucursales,
    iconoReportes,
    iconoUsuarios,
} from '@/assets/iconos/sidemenu/index.js';
import './Sidemenu.css';

export default function Sidemenu() {
    const { rolCodigo } = useRol();
    const ubicacion = useLocation();

    const [pendientes, setPendientes] = useState(0);
    const [facturasAbierto, setFacturasAbierto] = useState(ubicacion.pathname.startsWith('/facturas'));
    const [proveedoresAbierto, setProveedoresAbierto] = useState(ubicacion.pathname.startsWith('/proveedores'));

    // Señal de refresco inmediato (ver contextos/RefrescoContexto.js): facturas
    // la dispara al descartar un XML pendiente, para que el badge baje sin
    // esperar a que el usuario vuelva a navegar por el sidemenu.
    const señalRefrescoPendientes = useRefrescoPendientes();

    // Puebla el badge al arrancar la app, sin esperar a que el usuario
    // navegue dentro de Facturas — la propia página de facturas (fase 5-8) lo
    // vuelve a refrescar con datos más recientes en cuanto se visita.
    useEffect(() => {
        obtener(Endpoints.xmlPendientes)
            .then((datos) => setPendientes(Array.isArray(datos) ? datos.length : 0))
            .catch((error) => {
                // Un fallo aquí solo deja el badge en 0: la navegación del
                // sidemenu debe seguir funcionando aunque la API no responda.
                console.error('Error al cargar el contador de XML pendientes:', error);
            });
    }, [señalRefrescoPendientes]);

    const puedeVerUsuarios = rolCodigo === 'ADM';
    const ocultarParaCpp = rolCodigo === 'CPP';
    const puedeVerPendientes = rolCodigo === 'ADM' || rolCodigo === 'GGL';

    function claseBoton({ isActive }) {
        return isActive ? 'active' : undefined;
    }

    return (
        <div className="sidemenu-container">
            <NavLink to="/dashboard" className={claseBoton}>
                <img src={iconoDashboard} alt="dashboard" className="btn-icon" />
                DASHBOARD
            </NavLink>

            <div className="sidemenu-item-expandible">
                <div className="sidemenu-fila-principal">
                    <NavLink to="/facturas" end className={claseBoton}>
                        <img src={iconoFacturas} alt="facturas" className="btn-icon" />
                        FACTURAS
                    </NavLink>
                    {puedeVerPendientes && (
                        <button
                            type="button"
                            className="sidemenu-btn-expandir"
                            aria-label="Mostrar opciones de Facturas"
                            aria-expanded={facturasAbierto}
                            onClick={() => setFacturasAbierto((abierto) => !abierto)}
                        >
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="6 9 12 15 18 9" />
                            </svg>
                        </button>
                    )}
                </div>

                {puedeVerPendientes && facturasAbierto && (
                    <div className="sidemenu-submenu">
                        <NavLink to="/facturas?vista=pendientes" className="sidemenu-subitem">
                            <img src={iconoPendientes} alt="pendientes" className="btn-icon" />
                            PENDIENTES
                            {pendientes > 0 && <span className="invoxa-badge-contador">{pendientes}</span>}
                        </NavLink>
                    </div>
                )}
            </div>

            <NavLink to="/reportes" className={claseBoton}>
                <img src={iconoReportes} alt="reportes" className="btn-icon" />
                REPORTES
            </NavLink>

            {!ocultarParaCpp && (
                <div className="sidemenu-item-expandible">
                    <div className="sidemenu-fila-principal">
                        <NavLink to="/proveedores" end className={claseBoton}>
                            <img src={iconoProveedores} alt="proveedores" className="btn-icon" />
                            PROVEEDORES
                        </NavLink>
                        <button
                            type="button"
                            className="sidemenu-btn-expandir"
                            aria-label="Mostrar opciones de Proveedores"
                            aria-expanded={proveedoresAbierto}
                            onClick={() => setProveedoresAbierto((abierto) => !abierto)}
                        >
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="6 9 12 15 18 9" />
                            </svg>
                        </button>
                    </div>

                    {proveedoresAbierto && (
                        <div className="sidemenu-submenu">
                            {/* Sin ícono propio de "sucursales": se reutiliza el de
                                Proveedores, igual que en el original. */}
                            <NavLink to="/proveedores?vista=sucursales" className="sidemenu-subitem">
                                <img src={iconoSucursales} alt="sucursales" className="btn-icon" />
                                SUCURSALES
                            </NavLink>
                        </div>
                    )}
                </div>
            )}

            {puedeVerUsuarios && (
                <NavLink to="/usuarios" className={claseBoton}>
                    <img src={iconoUsuarios} alt="usuarios" className="btn-icon" />
                    USUARIOS
                </NavLink>
            )}

            {!ocultarParaCpp && (
                <NavLink to="/historial" className={claseBoton}>
                    <img src={iconoHistorial} alt="historial" className="btn-icon" />
                    HISTORIAL
                </NavLink>
            )}
        </div>
    );
}
