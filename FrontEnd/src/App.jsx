// Árbol de rutas de la app (reemplaza Js/Url.js + Js/Main.js + cargarComponente
// del frontend viejo). Rutas públicas: login y todo el flujo de recuperación
// de contraseña. Rutas privadas: envueltas en <RutaProtegida> dentro del
// <Layout> (header + sidemenu + contenido). Los ocho módulos ya están
// migrados y se cargan bajo demanda con React.lazy() (ver más abajo).
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { SesionProvider } from './contextos/SesionContexto.jsx';
import { useSesion } from './hooks/useSesion.js';
import RutaProtegida from './componentes/RutaProtegida.jsx';
import Layout from './layout/Layout.jsx';

import Login from './paginas/login/Login.jsx';
import RecuperarContrasena from './paginas/login/RecuperarContrasena.jsx';
import NuevaContrasena from './paginas/login/NuevaContrasena.jsx';
import ConfirmacionCambio from './paginas/login/ConfirmacionCambio.jsx';

// Code-splitting por ruta: cada módulo del sidemenu se baja como un chunk
// aparte con React.lazy(), en vez de ir todos en el bundle inicial (ver
// Frontend/3-estructura-frontend.md tras esta tanda: el bundle único rondaba
// 813 kB y Vite avisaba por el tamaño). Layout/Header/Sidemenu y el flujo de
// login se quedan con import estático arriba: son el camino crítico de
// entrada, y bloquearlos detrás de un lazy() solo movería el problema.
const Dashboard = lazy(() => import('./paginas/dashboard/Dashboard.jsx'));
const Facturas = lazy(() => import('./paginas/facturas/Facturas.jsx'));
const Proveedores = lazy(() => import('./paginas/proveedores/Proveedores.jsx'));
const Usuarios = lazy(() => import('./paginas/usuarios/Usuarios.jsx'));
const Perfil = lazy(() => import('./paginas/perfil/Perfil.jsx'));
const Reportes = lazy(() => import('./paginas/reportes/Reportes.jsx'));
const Historial = lazy(() => import('./paginas/historial/Historial.jsx'));
const Configuracion = lazy(() => import('./paginas/configuracion/Configuracion.jsx'));

// Fallback sobrio mientras baja el chunk del módulo (ver .invoxa-cargando-ruta
// en estilos/global.css). No es el overlay de Js/Cargando.jsx: ese está
// pensado para descargas/operaciones asíncronas dentro de una página ya
// montada, no para la transición de ruta en sí.
function CargandoRuta() {
    return (
        <div className="invoxa-cargando-ruta">
            <span className="invoxa-cargando-ruta-spinner" />
            Cargando módulo…
        </div>
    );
}

// Roles permitidos por ruta, espejo (solo UX) de RolRequeridoMixin del
// backend (ver Backend/2-estructura-backend.md, "Mapeo de endpoints → roles").
// `undefined` = cualquier sesión válida, sin restricción de rol.
const ROLES_USUARIOS = ['ADM'];
const ROLES_CONFIGURACION = ['ADM'];
const ROLES_PROVEEDORES_HISTORIAL = ['ADM', 'GGL', 'GDA'];

// Destino inicial tras entrar a "/": dashboard normalmente, o "Mi perfil" si
// el backend marcó la cuenta con contraseña vencida (mismo comportamiento de
// OldFrontEnd/Js/Main.js).
function InicioRedirect() {
    const { sesion } = useSesion();
    if (!sesion) return <Navigate to="/login" replace />;
    return <Navigate to={sesion.debe_cambiar_contrasena ? '/perfil' : '/dashboard'} replace />;
}

function RutasApp() {
    return (
        <Routes>
            {/* ---- Públicas ---- */}
            <Route path="/login" element={<Login />} />
            <Route path="/recuperar-contrasena" element={<RecuperarContrasena />} />
            <Route path="/nueva-contrasena" element={<NuevaContrasena />} />
            <Route path="/contrasena-actualizada" element={<ConfirmacionCambio />} />

            {/* ---- Privadas (header + sidemenu + RBAC) ---- */}
            <Route
                element={
                    <RutaProtegida>
                        <Layout />
                    </RutaProtegida>
                }
            >
                {/* Cada elemento lazy va envuelto en su propio <Suspense>, no uno
                    solo alrededor de todo el árbol de rutas: así el fallback
                    reemplaza solo el <Outlet/> (#content) mientras baja el
                    chunk, y header/sidemenu (montados una vez en Layout, fuera
                    de este árbol) nunca desaparecen ni se remontan. */}
                <Route path="/dashboard" element={<Suspense fallback={<CargandoRuta />}><Dashboard /></Suspense>} />
                <Route path="/facturas" element={<Suspense fallback={<CargandoRuta />}><Facturas /></Suspense>} />
                <Route
                    path="/proveedores"
                    element={
                        <RutaProtegida roles={ROLES_PROVEEDORES_HISTORIAL}>
                            <Suspense fallback={<CargandoRuta />}><Proveedores /></Suspense>
                        </RutaProtegida>
                    }
                />
                <Route
                    path="/usuarios"
                    element={
                        <RutaProtegida roles={ROLES_USUARIOS}>
                            <Suspense fallback={<CargandoRuta />}><Usuarios /></Suspense>
                        </RutaProtegida>
                    }
                />
                <Route path="/perfil" element={<Suspense fallback={<CargandoRuta />}><Perfil /></Suspense>} />
                <Route path="/reportes" element={<Suspense fallback={<CargandoRuta />}><Reportes /></Suspense>} />
                <Route
                    path="/historial"
                    element={
                        <RutaProtegida roles={ROLES_PROVEEDORES_HISTORIAL}>
                            <Suspense fallback={<CargandoRuta />}><Historial /></Suspense>
                        </RutaProtegida>
                    }
                />
                <Route
                    path="/configuracion"
                    element={
                        <RutaProtegida roles={ROLES_CONFIGURACION}>
                            <Suspense fallback={<CargandoRuta />}><Configuracion /></Suspense>
                        </RutaProtegida>
                    }
                />
            </Route>

            <Route path="/" element={<InicioRedirect />} />
            <Route path="*" element={<InicioRedirect />} />
        </Routes>
    );
}

export default function App() {
    return (
        <SesionProvider>
            <RutasApp />
        </SesionProvider>
    );
}
