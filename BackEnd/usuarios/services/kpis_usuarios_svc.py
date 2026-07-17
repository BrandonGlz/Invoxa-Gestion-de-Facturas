from django.db import connection

class UsuariosKpiService:
    @staticmethod
    def get_kpi_usuarios():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Usuarios_KPI";')

            columns = [col[0] for col in cursor.description]

            return [dict(zip(columns, row)) for row in cursor.fetchall()]
