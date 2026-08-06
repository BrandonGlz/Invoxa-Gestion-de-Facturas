from django.db import connection

from core.utils.db import dictfetchall

class ReportesKpiService:
    @staticmethod
    def get_kpi_reportes():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Reportes_KPI";')

            return dictfetchall(cursor)
