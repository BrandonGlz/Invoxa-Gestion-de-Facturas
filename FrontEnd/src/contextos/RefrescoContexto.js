// Mecanismo de refresco inmediato entre módulos, sin esperar al polling.
//
// Gap detectado al migrar facturas: en el frontend viejo, facturas.js
// importaba refrescarNotificaciones() de header.js y la llamaba tras
// autorizar/rechazar/pagar/descargar, para no esperar los 45s del sondeo de
// la campana (ver OldFrontEnd/Components/facturas/Methods/facturas.js y
// reportes.js). En React, Header.jsx y Sidemenu.jsx llevan su propio estado
// local y ninguna página puede pedirles que se refresquen.
//
// Se resuelve reutilizando el store mínimo ya existente (componentes/store.js,
// el mismo mecanismo detrás de Toast.jsx/Cargando.jsx) en vez de un Context
// con Provider: no hace falta envolver el árbol (Header/Sidemenu ya están
// montados una sola vez dentro de Layout) y evita una recarga completa de la
// campana o el badge — solo se dispara un contador que los componentes
// interesados usan como dependencia de su propio useEffect para refetch.
//
// Uso:
//   import { solicitarRefrescoNotificaciones } from '../../contextos/RefrescoContexto.js';
//   ...
//   await parchar(Endpoints.facturasAutorizar, { num: codigo });
//   solicitarRefrescoNotificaciones();
//
//   // en Header.jsx:
//   import { useRefrescoNotificaciones } from '../contextos/RefrescoContexto.js';
//   const señalRefresco = useRefrescoNotificaciones();
//   useEffect(() => { cargarNotificaciones(); ... }, [cargarNotificaciones, señalRefresco]);
import { useSyncExternalStore } from 'react';
import { crearStore } from '../componentes/store.js';

const storeNotificaciones = crearStore(0);
const storePendientes = crearStore(0);

/** Pide que la campana de notificaciones (Header) se refresque de inmediato. */
export function solicitarRefrescoNotificaciones() {
    storeNotificaciones.actualizar((contador) => contador + 1);
}

/** Pide que el badge de "XML pendientes" del sidemenu se refresque de inmediato. */
export function solicitarRefrescoPendientes() {
    storePendientes.actualizar((contador) => contador + 1);
}

/** Hook de suscripción para Header.jsx: cambia cada vez que se pide un refresco. */
export function useRefrescoNotificaciones() {
    return useSyncExternalStore(storeNotificaciones.suscribir, storeNotificaciones.obtenerEstado);
}

/** Hook de suscripción para Sidemenu.jsx: cambia cada vez que se pide un refresco. */
export function useRefrescoPendientes() {
    return useSyncExternalStore(storePendientes.suscribir, storePendientes.obtenerEstado);
}
