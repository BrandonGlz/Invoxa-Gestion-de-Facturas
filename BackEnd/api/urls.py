from django.urls import path, include
from rest_framework.routers import DefaultRouter

from dashboard.views import KpiFacturasView, GraficaBarrasView, GraficaPastelView
from usuarios.views import (
    LoginView,
    LogoutView,
    RecuperarContraView,
    ActualizarContraView,
    KpiUsuariosView,
    UsuariosDetalleListView,
    PersonaInsertView,
    UsuarioInsertView,
    UsuarioUpdateView,
)
from facturas.views import (
    FacturasView,
    FacturaDetalleView,
    SpFacturasView,
    ConceptoView,
    FacturaConceptoView,
    AutorizarFacturaView,
    RechazarFacturaView,
    PagoFacturaView,
    CargaFacturaXmlView,
    DescargaXmlFacturaView,
    DescargaPdfFacturaView,
    DescargaComprobanteFacturaView,
    XmlPendientesListView,
    DescargaXmlPendienteView,
    DescartarXmlPendienteView,
)
from proveedores.views import (
    ProveedoresListView,
    KpiProveedoresView,
    ProveedoresDetalleListView,
    SucursalesView,
    ProveedorInsertView,
    ProveedorUpdateView,
    KpiSucursalesView,
    SucursalesDetalleListView,
    SucursalInsertView,
    SucursalUpdateView,
)
from perfil.views import PerfilView, ActualizarContrasenaPerfilView
from reportes.views import (
    KpiReportesView,
    ReportesListView,
    GenerarReporteSistemaView,
    GenerarReportePersonalView,
    DescargaReporteView,
    VistaPreviaReporteView,
    ProgramarReporteSistemaView,
    ProgramarReportePersonalView,
)
from historial.views import KpiHistorialView, HistorialDetalleListView
from configuracion.views import ConfiguracionView
from notificaciones.views import NotificacionesListView, MarcarLeidasNotificacionesView
from simulador.views import (
    SimuladorIniciarView,
    SimuladorDetenerView,
    SimuladorEstadoView,
    SimuladorRegistrosInsertosView,
    SimuladorRegistrosCorreosView,
    SimuladorEnviarCorreosView,
    SimuladorGenerarXmlView,
    SimuladorDescargarCorreoView,
    SimuladorSesionView,
)

router = DefaultRouter()

urlpatterns = [
    path('login/', LoginView.as_view(), name='auth-login'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('recuperar-password/', RecuperarContraView.as_view(), name='auth-recuperar'),
    path('actualizar-password/', ActualizarContraView.as_view(), name='auth-actualizar'),

    path('kpis/facturas/', KpiFacturasView.as_view(), name='kpi-facturas'),
    path('kpis/barras/', GraficaBarrasView.as_view(), name='kpi-barras'),
    path('kpis/pastel/', GraficaPastelView.as_view(), name='kpi-pastel'),
    path('kpis/reportes/', KpiReportesView.as_view(), name='kpi-reportes'),
    path('kpis/proveedores/', KpiProveedoresView.as_view(), name='kpi-proveedores'),
    path('kpis/usuarios/', KpiUsuariosView.as_view(), name='kpi-usuarios'),
    path('kpis/historial/', KpiHistorialView.as_view(), name='kpi-historial'),
    path('kpis/sucursales/', KpiSucursalesView.as_view(), name='kpi-sucursales'),

    path('facturas/', FacturasView.as_view(), name='facturas'),
    path('facturas/<int:num>/', FacturaDetalleView.as_view(), name='factura-detalle'),
    path('facturas/insert/', SpFacturasView.as_view(), name='facturas-insert'),
    path('facturas/conceptos/', ConceptoView.as_view(), name='facturas-concepto-insert'),
    path('facturas/conceptos/asociar/', FacturaConceptoView.as_view(), name='facturas-concepto-asociar'),
    path('facturas/autorizar/', AutorizarFacturaView.as_view(), name='facturas-autorizar'),
    path('facturas/rechazar/', RechazarFacturaView.as_view(), name='facturas-rechazar'),
    path('facturas/pago/', PagoFacturaView.as_view(), name='facturas-pago'),
    path('facturas/cargar-xml/', CargaFacturaXmlView.as_view(), name='facturas-cargar-xml'),
    path('facturas/<int:num>/descargar-xml/', DescargaXmlFacturaView.as_view(), name='facturas-descargar-xml'),
    path('facturas/<int:num>/descargar-pdf/', DescargaPdfFacturaView.as_view(), name='facturas-descargar-pdf'),
    path('facturas/<int:num>/descargar-comprobante/', DescargaComprobanteFacturaView.as_view(), name='facturas-descargar-comprobante'),
    path('facturas/xml-pendientes/', XmlPendientesListView.as_view(), name='facturas-xml-pendientes'),
    path('facturas/xml-pendientes/<int:num>/descargar/', DescargaXmlPendienteView.as_view(), name='facturas-xml-pendientes-descargar'),
    path('facturas/xml-pendientes/<int:num>/descartar/', DescartarXmlPendienteView.as_view(), name='facturas-xml-pendientes-descartar'),

    path('proveedores/', ProveedoresListView.as_view(), name='proveedores-list'),
    path('proveedores/tabla/', ProveedoresDetalleListView.as_view(), name='proveedores-tabla'),
    path('proveedores/insert/', ProveedorInsertView.as_view(), name='proveedores-insert'),
    path('proveedores/<int:num>/', ProveedorUpdateView.as_view(), name='proveedores-update'),
    path('proveedores/sucursales/', SucursalesView.as_view(), name='proveedores-sucursales'),

    path('sucursales/tabla/', SucursalesDetalleListView.as_view(), name='sucursales-tabla'),
    path('sucursales/insert/', SucursalInsertView.as_view(), name='sucursales-insert'),
    path('sucursales/<int:num>/', SucursalUpdateView.as_view(), name='sucursales-update'),

    path('usuarios/tabla/', UsuariosDetalleListView.as_view(), name='usuarios-tabla'),
    path('usuarios/persona/', PersonaInsertView.as_view(), name='usuarios-persona-insert'),
    path('usuarios/insert/', UsuarioInsertView.as_view(), name='usuarios-insert'),
    path('usuarios/<int:num>/', UsuarioUpdateView.as_view(), name='usuarios-update'),

    path('reportes/', ReportesListView.as_view(), name='reportes-list'),
    path('reportes/generar-sistema/', GenerarReporteSistemaView.as_view(), name='reportes-generar-sistema'),
    path('reportes/generar-personal/', GenerarReportePersonalView.as_view(), name='reportes-generar-personal'),
    path('reportes/<int:num>/descargar/', DescargaReporteView.as_view(), name='reportes-descargar'),
    path('reportes/<int:num>/vista-previa/', VistaPreviaReporteView.as_view(), name='reportes-vista-previa'),
    path('reportes/programar-sistema/', ProgramarReporteSistemaView.as_view(), name='reportes-programar-sistema'),
    path('reportes/programar-personal/', ProgramarReportePersonalView.as_view(), name='reportes-programar-personal'),

    path('perfil/<int:num_usuario>/', PerfilView.as_view(), name='perfil-detalle'),
    path('perfil/<int:num_usuario>/contrasena/', ActualizarContrasenaPerfilView.as_view(), name='perfil-actualizar-contrasena'),

    path('historial/tabla/', HistorialDetalleListView.as_view(), name='historial-tabla'),

    path('configuracion/', ConfiguracionView.as_view(), name='configuracion'),

    path('notificaciones/', NotificacionesListView.as_view(), name='notificaciones-list'),
    path('notificaciones/leidas/', MarcarLeidasNotificacionesView.as_view(), name='notificaciones-leidas'),

    path('simulador/iniciar/', SimuladorIniciarView.as_view(), name='simulador-iniciar'),
    path('simulador/detener/', SimuladorDetenerView.as_view(), name='simulador-detener'),
    path('simulador/estado/', SimuladorEstadoView.as_view(), name='simulador-estado'),
    path('simulador/registros/insertos/', SimuladorRegistrosInsertosView.as_view(), name='simulador-registros-insertos'),
    path('simulador/registros/correos/', SimuladorRegistrosCorreosView.as_view(), name='simulador-registros-correos'),
    path('simulador/correos/enviar/', SimuladorEnviarCorreosView.as_view(), name='simulador-correos-enviar'),
    path('simulador/correos/generar/', SimuladorGenerarXmlView.as_view(), name='simulador-correos-generar'),
    path('simulador/correos/<int:num>/descargar/', SimuladorDescargarCorreoView.as_view(), name='simulador-correos-descargar'),
    path('simulador/sesion/', SimuladorSesionView.as_view(), name='simulador-sesion'),

    path('', include(router.urls)),
]
