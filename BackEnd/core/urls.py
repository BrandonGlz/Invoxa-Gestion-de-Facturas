from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import KpiFacturasView, GraficaBarrasView, GraficaPastelView 
from .views import LoginView, RecuperarContraView
from .views import ActualizarContraView
from .views import FacturasView, ProveedoresListView, FacturaDetalleView
from .views import SpFacturasView, ConceptoView, FacturaConceptoView
from .views import AutorizarFacturaView
from .views import CargaFacturaXmlView, DescargaXmlFacturaView

router = DefaultRouter()

urlpatterns = [
    path('kpis/facturas/', KpiFacturasView.as_view(), name='kpi-facturas'),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('recuperar-password/', RecuperarContraView.as_view(), name='auth-recuperar'),
    path('actualizar-password/', ActualizarContraView.as_view(), name='auth-actualizar'),
    path('kpis/facturas/', KpiFacturasView.as_view(), name='kpi-facturas'),
    path('kpis/barras/', GraficaBarrasView.as_view(), name='kpi-barras'),
    path('kpis/pastel/', GraficaPastelView.as_view(), name='kpi-pastel'),
    path('facturas/', FacturasView.as_view(), name='facturas'),
    path('facturas/<int:num>/', FacturaDetalleView.as_view(), name='factura-detalle'),
    path('proveedores/', ProveedoresListView.as_view(), name='proveedores-list'),
    path('facturas/insert/', SpFacturasView.as_view(), name='facturas-insert'),
    path('facturas/conceptos/', ConceptoView.as_view(), name='facturas-concepto-insert'),
    path('facturas/conceptos/asociar/', FacturaConceptoView.as_view(), name='facturas-concepto-asociar'),
    path('facturas/autorizar/', AutorizarFacturaView.as_view(), name='facturas-autorizar'),
    path('facturas/cargar-xml/', CargaFacturaXmlView.as_view(), name='facturas-cargar-xml'),
    path('facturas/<int:num>/descargar-xml/', DescargaXmlFacturaView.as_view(), name='facturas-descargar-xml'),
    path('', include(router.urls)),
]

