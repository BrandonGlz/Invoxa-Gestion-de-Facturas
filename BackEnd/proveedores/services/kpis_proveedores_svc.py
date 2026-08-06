from django.db import connection

from core.utils.db import dictfetchall

class ProveedoresKpiService:
    @staticmethod
    def get_kpi_proveedores():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Proveedores_KPI";')

            return dictfetchall(cursor)
