// Contexto de sesión: reemplaza sessionStorage.invoxa_session + el evento
// 'invoxa:sesion-actualizada' del frontend viejo por un Context de React.
//
// Contrato que se conserva sin cambios (no renombrar la clave, la leen otras
// partes del sistema igual que antes): sessionStorage.invoxa_session guarda
// el objeto JSON completo que devuelve el login — num, usuario, nombre_pila,
// prim_apell, seg_apell, correo, rol, rol_codigo, debe_cambiar_contrasena.
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CLAVE_SESION } from '../config/entorno.js';

const SesionContexto = createContext(null);

function leerSesionAlmacenada() {
    try {
        const bruto = sessionStorage.getItem(CLAVE_SESION);
        return bruto ? JSON.parse(bruto) : null;
    } catch (error) {
        console.warn('Sesión ilegible en sessionStorage:', error);
        return null;
    }
}

export function SesionProvider({ children }) {
    const [sesion, setSesion] = useState(leerSesionAlmacenada);

    // Reemplaza el POST /api/login/ exitoso: guarda el objeto completo del
    // login tal cual lo devuelve el backend.
    const iniciarSesion = useCallback((datosSesion) => {
        sessionStorage.setItem(CLAVE_SESION, JSON.stringify(datosSesion));
        setSesion(datosSesion);
    }, []);

    // El logout real (POST /api/logout/) lo dispara quien llama a esto (ver
    // layout/Header.jsx) ANTES de invocar cerrarSesion, para que la cookie del
    // servidor también se invalide (logout bilateral).
    const cerrarSesion = useCallback(() => {
        sessionStorage.removeItem(CLAVE_SESION);
        setSesion(null);
    }, []);

    // Reemplaza el evento 'invoxa:sesion-actualizada' que perfil.js disparaba
    // sobre `window` tras editar datos personales: aquí header.js ya no
    // necesita escuchar nada, el Context re-renderiza solo.
    const actualizarSesion = useCallback((cambios) => {
        setSesion((actual) => {
            if (!actual) return actual;
            const nueva = { ...actual, ...cambios };
            sessionStorage.setItem(CLAVE_SESION, JSON.stringify(nueva));
            return nueva;
        });
    }, []);

    const valor = useMemo(
        () => ({ sesion, iniciarSesion, cerrarSesion, actualizarSesion }),
        [sesion, iniciarSesion, cerrarSesion, actualizarSesion],
    );

    return <SesionContexto.Provider value={valor}>{children}</SesionContexto.Provider>;
}

export function useSesionContexto() {
    const contexto = useContext(SesionContexto);
    if (!contexto) {
        throw new Error('useSesionContexto debe usarse dentro de <SesionProvider>.');
    }
    return contexto;
}
