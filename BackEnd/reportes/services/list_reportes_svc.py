from django.db import connection

from core.utils.db import dictfetchall

class ReportesService:
    @staticmethod
    def get_reportes():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Reportes_List";')

            return dictfetchall(cursor)
