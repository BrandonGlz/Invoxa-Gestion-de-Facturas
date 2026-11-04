// Todas las URLs de la API en un solo lugar, como rutas RELATIVAS (sin host:
// el host lo agrega servicios/api.js a partir de VITE_API_URL). Antes cada
// componente del frontend viejo traía su propio "http://localhost:8000/api/..."
// hardcodeado y repetido; esto reemplaza esas constantes dispersas.
//
// Convención: funciones para rutas con parámetro, strings para rutas fijas —
// igual que las constantes URL_API_* que reemplaza (ver facturas.js, etc.).

export const Endpoints = {
    // ---- Autenticación ----
    login: '/login/',
    logout: '/logout/',
    recuperarPassword: '/recuperar-password/',
    actualizarPassword: '/actualizar-password/',

    // ---- Dashboard / KPIs ----
    kpiFacturas: '/kpis/facturas/',
    graficaBarras: '/kpis/barras/',
    graficaPastel: '/kpis/pastel/',

    // ---- Facturas ----
    facturas: '/facturas/',
    facturaDetalle: (num) => `/facturas/${num}/`,
    facturasInsert: '/facturas/insert/',
    facturasAutorizar: '/facturas/autorizar/',
    facturasRechazar: '/facturas/rechazar/',
    facturasCargarXml: '/facturas/cargar-xml/',
    facturasConceptos: '/facturas/conceptos/',
    facturasConceptoAsociar: '/facturas/conceptos/asociar/',
    facturasPago: '/facturas/pago/',
    facturaDescargarXml: (num) => `/facturas/${num}/descargar-xml/`,
    facturaDescargarPdf: (num) => `/facturas/${num}/descargar-pdf/`,
    facturaDescargarComprobante: (num) => `/facturas/${num}/descargar-comprobante/`,
    xmlPendientes: '/facturas/xml-pendientes/',
    xmlPendienteDescargar: (num) => `/facturas/xml-pendientes/${num}/descargar/`,
    xmlPendienteDescartar: (num) => `/facturas/xml-pendientes/${num}/descartar/`,

    // ---- Proveedores ----
    proveedores: '/proveedores/',
    proveedoresInsert: '/proveedores/insert/',
    proveedor: (num) => `/proveedores/${num}/`,
    kpiProveedores: '/kpis/proveedores/',
    proveedoresTabla: '/proveedores/tabla/',
    proveedoresSucursales: '/proveedores/sucursales/',
    kpiSucursales: '/kpis/sucursales/',
    sucursalesTabla: '/sucursales/tabla/',
    sucursalesInsert: '/sucursales/insert/',
    sucursal: (num) => `/sucursales/${num}/`,

    // ---- Usuarios ----
    kpiUsuarios: '/kpis/usuarios/',
    usuariosTabla: '/usuarios/tabla/',
    usuariosPersona: '/usuarios/persona/',
    usuariosInsert: '/usuarios/insert/',
    usuario: (num) => `/usuarios/${num}/`,

    // ---- Perfil ----
    perfil: (numUsuario) => `/perfil/${numUsuario}/`,
    perfilContrasena: (numUsuario) => `/perfil/${numUsuario}/contrasena/`,

    // ---- Reportes ----
    kpiReportes: '/kpis/reportes/',
    reportes: '/reportes/',
    reportesGenerarSistema: '/reportes/generar-sistema/',
    reportesGenerarPersonal: '/reportes/generar-personal/',
    reportesProgramarSistema: '/reportes/programar-sistema/',
    reportesProgramarPersonal: '/reportes/programar-personal/',
    reporteDescargar: (num) => `/reportes/${num}/descargar/`,
    reporteVistaPrevia: (num) => `/reportes/${num}/vista-previa/`,

    // ---- Historial ----
    kpiHistorial: '/kpis/historial/',
    historialTabla: '/historial/tabla/',

    // ---- Configuración del sistema ----
    configuracion: '/configuracion/',

    // ---- Notificaciones ----
    notificaciones: '/notificaciones/',
    notificacionesLeidas: '/notificaciones/leidas/',
};
