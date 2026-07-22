from django.db import connections

# Tope de renglones que trae la pantalla de Historial; igual que en el resto
# del proyecto, el filtrado/búsqueda sobre esta lista se hace en el cliente.
LIMITE_ACTIVIDAD_RECIENTE = 100


class HistorialDetalleService:
    @staticmethod
    def get_actividad_reciente():
        with connections['movimientos'].cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Historial_Reciente" LIMIT %s;', [LIMITE_ACTIVIDAD_RECIENTE])

            columns = [col[0] for col in cursor.description]

            return [dict(zip(columns, row)) for row in cursor.fetchall()]
