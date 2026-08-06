from django.db import connection

from core.utils.db import dictfetchall

class ProveedoresService:
    @staticmethod
    def get_list_proveedores():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Proveedores_List";')

            return dictfetchall(cursor)
