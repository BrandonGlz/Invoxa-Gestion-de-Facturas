from django.db import connection

class FacturasService:
    @staticmethod
    def get_facturas():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Facturas";')
            
            columns = [col[0] for col in cursor.description]
            
            return [dict(zip(columns, row)) for row in cursor.fetchall()]
    @staticmethod
    def get_list_proveedores():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Proveedores_List";')
            
            columns = [col[0] for col in cursor.description]
            
            return [dict(zip(columns, row)) for row in cursor.fetchall()]