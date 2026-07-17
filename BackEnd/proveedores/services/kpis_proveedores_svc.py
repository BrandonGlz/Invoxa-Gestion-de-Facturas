from django.db import connection

class ProveedoresKpiService:
    @staticmethod
    def get_kpi_proveedores():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Proveedores_KPI";')

            columns = [col[0] for col in cursor.description]

            return [dict(zip(columns, row)) for row in cursor.fetchall()]
