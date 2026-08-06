from django.db import connection

from core.utils.db import dictfetchall

class ProveedoresDetalleService:
    @staticmethod
    def get_proveedores_detalle():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Proveedores_Detalle_List";')

            return dictfetchall(cursor)
