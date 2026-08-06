from django.db import connection

from core.utils.db import dictfetchall

class UsuariosDetalleService:
    @staticmethod
    def get_usuarios_detalle():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Usuarios_Detalle_List";')

            return dictfetchall(cursor)
