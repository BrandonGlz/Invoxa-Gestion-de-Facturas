from django.db import connection

from core.utils.db import dictfetchall

class SucursalesKpiService:
    @staticmethod
    def get_kpis():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Sucursales_KPI";')

            return dictfetchall(cursor)
