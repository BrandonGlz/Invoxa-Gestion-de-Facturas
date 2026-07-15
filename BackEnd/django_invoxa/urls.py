from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('api.urls')),  # Redirige el tráfico hacia api/urls.py, que agrega las rutas de cada app de módulo
]

