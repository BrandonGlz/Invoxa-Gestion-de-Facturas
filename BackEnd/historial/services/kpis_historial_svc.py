from django.db import connections


class HistorialKpiService:
    @staticmethod
    def get_kpi_historial():
        with connections['movimientos'].cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Historial_KPI";')

            columns = [col[0] for col in cursor.description]

            return [dict(zip(columns, row)) for row in cursor.fetchall()]
