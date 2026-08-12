from django.db import connections

# Tope de renglones que trae cada página de la pantalla de Historial; igual que
# en el resto del proyecto, el filtrado/búsqueda sobre esa lista se hace en el
# cliente.
LIMITE_ACTIVIDAD_RECIENTE = 100


class HistorialDetalleService:
    @staticmethod
    def get_actividad_reciente(fecha_cursor=None, limite=LIMITE_ACTIVIDAD_RECIENTE):
        """
        Página del historial. A diferencia de facturas/proveedores/usuarios,
        aquí NO se pagina por offset sino por cursor de fecha (keyset): el
        listado es cronológico y crece por arriba, así que un OFFSET repetiría
        o se saltaría movimientos en cuanto entre uno nuevo entre dos
        peticiones.

        `fecha_cursor` es la fecha del último movimiento ya mostrado; se piden
        los estrictamente anteriores. Sin cursor, se devuelve la primera página.

        Devuelve el mismo sobre que consultar_pagina salvo 'total' (contar toda
        la tabla de movimientos en cada scroll no aporta nada a esta pantalla):
        {'resultados', 'hay_mas', 'fecha_cursor'}, donde 'fecha_cursor' es el
        valor que hay que mandar para pedir la página siguiente.
        """
        if fecha_cursor:
            consulta = (
                'SELECT * FROM "VW_Historial_Reciente" WHERE fecha < %s '
                'ORDER BY fecha DESC LIMIT %s;'
            )
            parametros = [fecha_cursor, limite]
        else:
            consulta = 'SELECT * FROM "VW_Historial_Reciente" ORDER BY fecha DESC LIMIT %s;'
            parametros = [limite]

        with connections['movimientos'].cursor() as cursor:
            cursor.execute(consulta, parametros)

            columns = [col[0] for col in cursor.description]
            filas = [dict(zip(columns, row)) for row in cursor.fetchall()]

        return {
            'resultados': filas,
            # Se pidió `limite` y vinieron `limite`: puede haber más atrás. Si
            # vinieron menos, ya se llegó al final.
            'hay_mas': len(filas) == limite,
            'fecha_cursor': filas[-1]['fecha'] if filas else None,
        }
