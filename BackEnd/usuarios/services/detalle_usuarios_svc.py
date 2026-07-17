from django.db import connection

class UsuariosDetalleService:
    @staticmethod
    def get_usuarios_detalle():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Usuarios_Detalle_List";')

            columns = [col[0] for col in cursor.description]

            return [dict(zip(columns, row)) for row in cursor.fetchall()]
