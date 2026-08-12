from django.db import connection

from core.utils.db import dictfetchall
from core.utils.contrasenas import hashear_contrasena

class RecuperarService:

    @staticmethod
    def obtener_usuario_por_correo(correo):
        with connection.cursor() as cursor:
            query = """
                SELECT p.num AS num_persona, u.num AS num_usuario, p.correo, u.nombre
                FROM PERSONA AS p
                INNER JOIN USUARIO AS u ON p.num = u.persona
                WHERE p.correo = %s
            """
            cursor.execute(query, [correo])
            return dictfetchall(cursor)

    @staticmethod
    def actualizar_contrasena(num_usuario, nueva_contra):
        # Se guarda hasheada y se limpia la marca de cambio forzado: el usuario
        # acaba de elegir su propia contraseña en el flujo de recuperacion.
        with connection.cursor() as cursor:
            query = ('UPDATE USUARIO SET "contraseña" = %s, '
                     'debe_cambiar_contrasena = FALSE WHERE num = %s;')
            cursor.execute(query, [hashear_contrasena(nueva_contra), num_usuario])
            # Retorna el número de filas afectadas
            return cursor.rowcount
        