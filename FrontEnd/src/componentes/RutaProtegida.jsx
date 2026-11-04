// Reemplaza el guard de OldFrontEnd/Js/Main.js (revisaba sessionStorage al
// cargar la página y redirigía a login si no había sesión). Aquí se aplica
// por ruta con react-router: si no hay sesión, redirige a /login guardando
// la ruta original en ?next= (mismo mecanismo de "next" que ya validaba
// login.js — solo se aceptan rutas relativas, nunca un origen externo).
//
// `roles` (opcional) exige además que sesion.rol_codigo esté en la lista —
// espejo en UI de RolRequeridoMixin/TieneRolPermitido del backend. Es solo
// UX: el backend sigue siendo quien de verdad rechaza con 401/403.
import { Navigate, useLocation } from 'react-router-dom';
import { useSesion } from '../hooks/useSesion.js';
import { useRol } from '../hooks/useRol.js';

export default function RutaProtegida({ roles, children }) {
    const { sesion } = useSesion();
    const { tieneRol } = useRol();
    const ubicacion = useLocation();

    if (!sesion) {
        const next = encodeURIComponent(ubicacion.pathname + ubicacion.search);
        return <Navigate to={`/login?next=${next}`} replace />;
    }

    if (roles && !tieneRol(roles)) {
        return <Navigate to="/dashboard" replace />;
    }

    return children;
}
