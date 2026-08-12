import calendar
from datetime import date

from django.db import connection

from core.utils.db import dictfetchall


class ConfiguracionService:
    """
    Parámetros globales del sistema (perfil fiscal de la empresa + tiempos de
    pago). CONFIGURACION_SISTEMA guarda un solo renglón, así que no hay id que
    recibir: siempre se opera sobre el primero por `num`.
    """

    @staticmethod
    def obtener_configuracion():
        """
        Devuelve el renglón único de CONFIGURACION_SISTEMA. Si dia_corte está
        en NULL en la BD, se resuelve aquí al último día del mes actual (modo
        "automático"); un valor fijo guardado se respeta tal cual.

        Devuelve None si no hay configuración registrada.
        """
        with connection.cursor() as cursor:
            cursor.execute("SELECT * FROM configuracion_sistema ORDER BY num LIMIT 1;")
            filas = dictfetchall(cursor)

        if not filas:
            return None

        datos = filas[0]

        if datos.get('dia_corte') is None:
            hoy = date.today()
            datos['dia_corte'] = calendar.monthrange(hoy.year, hoy.month)[1]

        return datos

    @staticmethod
    def actualizar_configuracion(datos):
        """
        Update parcial: los campos ausentes de `datos` no se tocan. `dia_corte`
        y `max_antiguedad_dias` son especiales -- si la clave *está presente*
        en `datos` (aunque su valor sea None/null), se escribe tal cual
        (None = volver a modo automático / sin límite); si la clave no viene en
        absoluto, no se toca. Por eso la SP recibe un booleano aparte para cada
        uno: el COALESCE de los demás campos nunca podría escribir un NULL.
        """
        actualizar_dia_corte = 'dia_corte' in datos
        actualizar_max_antiguedad = 'max_antiguedad_dias' in datos

        # dia_corte va con ::SMALLINT explícito: el driver manda los enteros de
        # Python como `integer`, y Postgres no coacciona integer -> smallint de
        # forma implícita al resolver el procedimiento (fallaría con "procedure
        # ... does not exist"). El cast también sirve para el NULL.
        with connection.cursor() as cursor:
            cursor.execute(
                """
                CALL sp_actualizar_configuracion_sistema(%s,%s,%s,%s,%s,%s,%s,%s::SMALLINT,%s,%s);
                """,
                [
                    datos.get('razon_social'),
                    datos.get('rfc'),
                    datos.get('celular'),
                    datos.get('correo'),
                    datos.get('moneda'),
                    datos.get('plazo_pago_dias'),
                    actualizar_dia_corte,
                    datos.get('dia_corte'),
                    datos.get('max_antiguedad_dias'),
                    actualizar_max_antiguedad,
                ],
            )

        return ConfiguracionService.obtener_configuracion()
