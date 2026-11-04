from django.db import connection

from core.errores import ServiceError
from core.utils.contrasenas import verificar_contrasena, hashear_contrasena


class PerfilError(ServiceError):
    pass


class PerfilService:
    @staticmethod
    def obtener_perfil(num_usuario):
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    u.num AS num_usuario,
                    u.nombre AS usuario,
                    p.nombre_pila,
                    p.prim_apell,
                    p.seg_apell,
                    p.correo,
                    r.descripcion AS rol
                FROM usuario u
                INNER JOIN persona p ON u.persona = p.num
                INNER JOIN rol r ON u.rol = r.codigo
                WHERE u.num = %s
                """,
                [num_usuario],
            )
            fila = cursor.fetchone()
            if fila is None:
                return None
            columnas = [col[0] for col in cursor.description]
            return dict(zip(columnas, fila))

    @staticmethod
    def actualizar_datos_personales(num_usuario, nombre_pila, prim_apell, seg_apell, correo):
        with connection.cursor() as cursor:
            cursor.execute(
                "CALL sp_actualizar_persona(%s,%s,%s,%s,%s,%s);",
                [num_usuario, nombre_pila, prim_apell, seg_apell, correo, None],
            )
            fila = cursor.fetchone()

        if not fila or fila[0] is None:
            raise PerfilError('El usuario no existe.', 404)

        return PerfilService.obtener_perfil(num_usuario)

    @staticmethod
    def actualizar_contrasena(num_usuario, contrasena_actual, contrasena_nueva):
        # La contraseña actual se verifica aqui y no en el SP: al estar
        # hasheada no se puede comparar dentro de SQL (cada hash lleva sal).
        with connection.cursor() as cursor:
            cursor.execute('SELECT "contraseña" FROM usuario WHERE num = %s', [num_usuario])
            fila = cursor.fetchone()

        if fila is None or not verificar_contrasena(contrasena_actual, fila[0]):
            raise PerfilError('La contraseña actual no es correcta.', 401)

        with connection.cursor() as cursor:
            cursor.execute(
                "CALL sp_actualizar_contrasena_perfil(%s,%s,%s);",
                [num_usuario, hashear_contrasena(contrasena_nueva), None],
            )
            fila = cursor.fetchone()

        return bool(fila[0]) if fila else False
