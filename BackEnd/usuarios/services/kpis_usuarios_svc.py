from django.db import connection

from core.utils.db import dictfetchall

class UsuariosKpiService:
    @staticmethod
    def get_kpi_usuarios():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Usuarios_KPI";')

            return dictfetchall(cursor)
