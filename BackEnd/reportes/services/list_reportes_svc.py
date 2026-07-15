from django.db import connection

class ReportesService:
    @staticmethod
    def get_reportes():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Reportes_List";')

            columns = [col[0] for col in cursor.description]

            return [dict(zip(columns, row)) for row in cursor.fetchall()]
