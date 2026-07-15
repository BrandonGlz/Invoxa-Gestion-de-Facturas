from django.db import connection

class ReportesKpiService:
    @staticmethod
    def get_kpi_reportes():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Reportes_KPI";')

            columns = [col[0] for col in cursor.description]

            return [dict(zip(columns, row)) for row in cursor.fetchall()]
