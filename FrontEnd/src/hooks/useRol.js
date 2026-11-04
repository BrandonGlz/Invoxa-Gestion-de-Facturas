// RBAC en UI: sustituye el ocultamiento por atributo [hidden] que hacían
// header.js/sidemenu.js/facturas.js del frontend viejo (ver
// Frontend/3-estructura-frontend.md, sección "Ocultamiento de UI por rol").
// Esto es solo UX — la protección real sigue siendo del backend
// (core/permisos.py, TieneRolPermitido); un usuario que fuerce la UI igual
// recibe 401/403 del servidor.
import { useMemo } from 'react';
import { useSesion } from './useSesion.js';

export function useRol() {
    const { sesion } = useSesion();
    const rolCodigo = sesion?.rol_codigo ?? null;

    const tieneRol = useMemo(
        () => (rolesPermitidos) => {
            // Sin lista de roles: cualquier sesión válida pasa (igual que
            // `roles_permitidos = None` en el backend).
            if (!rolesPermitidos || rolesPermitidos.length === 0) return Boolean(rolCodigo);
            return rolesPermitidos.includes(rolCodigo);
        },
        [rolCodigo],
    );

    return { rolCodigo, tieneRol };
}
