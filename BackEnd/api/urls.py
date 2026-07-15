from django.urls import path, include
from rest_framework.routers import DefaultRouter

from dashboard.views import KpiFacturasView, GraficaBarrasView, GraficaPastelView
from usuarios.views import LoginView, RecuperarContraView, ActualizarContraView
from facturas.views import (
    FacturasView,
    FacturaDetalleView,
    SpFacturasView,
    ConceptoView,
    FacturaConceptoView,
    AutorizarFacturaView,
    CargaFacturaXmlView,
    DescargaXmlFacturaView,
)
from proveedores.views import ProveedoresListView
from perfil.views import PerfilView, ActualizarContrasenaPerfilView
from reportes.views import (
    KpiReportesView,
    ReportesListView,
    GenerarReporteSistemaView,
    GenerarReportePersonalView,
    DescargaReporteView,
    ProgramarReporteSistemaView,
    ProgramarReportePersonalView,
)

router = DefaultRouter()

urlpatterns = [
    path('login/', LoginView.as_view(), name='auth-login'),
    path('recuperar-password/', RecuperarContraView.as_view(), name='auth-recuperar'),
    path('actualizar-password/', ActualizarContraView.as_view(), name='auth-actualizar'),

    path('kpis/facturas/', KpiFacturasView.as_view(), name='kpi-facturas'),
    path('kpis/barras/', GraficaBarrasView.as_view(), name='kpi-barras'),
    path('kpis/pastel/', GraficaPastelView.as_view(), name='kpi-pastel'),
    path('kpis/reportes/', KpiReportesView.as_view(), name='kpi-reportes'),

    path('facturas/', FacturasView.as_view(), name='facturas'),
    path('facturas/<int:num>/', FacturaDetalleView.as_view(), name='factura-detalle'),
    path('facturas/insert/', SpFacturasView.as_view(), name='facturas-insert'),
    path('facturas/conceptos/', ConceptoView.as_view(), name='facturas-concepto-insert'),
    path('facturas/conceptos/asociar/', FacturaConceptoView.as_view(), name='facturas-concepto-asociar'),
    path('facturas/autorizar/', AutorizarFacturaView.as_view(), name='facturas-autorizar'),
    path('facturas/cargar-xml/', CargaFacturaXmlView.as_view(), name='facturas-cargar-xml'),
    path('facturas/<int:num>/descargar-xml/', DescargaXmlFacturaView.as_view(), name='facturas-descargar-xml'),

    path('proveedores/', ProveedoresListView.as_view(), name='proveedores-list'),

    path('reportes/', ReportesListView.as_view(), name='reportes-list'),
    path('reportes/generar-sistema/', GenerarReporteSistemaView.as_view(), name='reportes-generar-sistema'),
    path('reportes/generar-personal/', GenerarReportePersonalView.as_view(), name='reportes-generar-personal'),
    path('reportes/<int:num>/descargar/', DescargaReporteView.as_view(), name='reportes-descargar'),
    path('reportes/programar-sistema/', ProgramarReporteSistemaView.as_view(), name='reportes-programar-sistema'),
    path('reportes/programar-personal/', ProgramarReportePersonalView.as_view(), name='reportes-programar-personal'),

    path('perfil/<int:num_usuario>/', PerfilView.as_view(), name='perfil-detalle'),
    path('perfil/<int:num_usuario>/contrasena/', ActualizarContrasenaPerfilView.as_view(), name='perfil-actualizar-contrasena'),


    path('', include(router.urls)),
]
