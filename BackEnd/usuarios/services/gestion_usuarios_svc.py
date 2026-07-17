import unicodedata

from django.db import connection


class UsuarioError(Exception):
    def __init__(self, mensaje, status=400):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.status = status


def _generar_nombre_usuario(cursor, nombre_pila, prim_apell):
    base = unicodedata.normalize('NFKD', nombre_pila[:1] + prim_apell).encode('ascii', 'ignore').decode('ascii')
    base = ''.join(ch for ch in base if ch.isalnum()) or 'usuario'

    nombre_usuario = base
    sufijo = 1
    while True:
        cursor.execute('SELECT 1 FROM usuario WHERE nombre = %s', [nombre_usuario])
        if cursor.fetchone() is None:
            return nombre_usuario
        sufijo += 1
        nombre_usuario = f'{base}{sufijo}'


class GestionUsuariosService:
    @staticmethod
    def obtener_usuario(num_usuario):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT u.num, p.num AS num_persona, p.nombre_pila, p.prim_apell, p.seg_apell,
                       p.correo, u.rol, u.estado
                FROM usuario u
                INNER JOIN persona p ON p.num = u.persona
                WHERE u.num = %s
                ''',
                [num_usuario],
            )
            fila = cursor.fetchone()
            if fila is None:
                return None
            columnas = [col[0] for col in cursor.description]
            return dict(zip(columnas, fila))

    @staticmethod
    def crear_persona(nombre_pila, prim_apell, seg_apell, correo):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                INSERT INTO persona (nombre_pila, prim_apell, seg_apell, correo)
                VALUES (%s, %s, %s, %s)
                RETURNING num;
                ''',
                [nombre_pila, prim_apell, seg_apell, correo],
            )
            return cursor.fetchone()[0]

    @staticmethod
    def crear_usuario(num_persona, rol, estado, contrasena):
        with connection.cursor() as cursor:
            cursor.execute('SELECT nombre_pila, prim_apell FROM persona WHERE num = %s', [num_persona])
            fila = cursor.fetchone()
            if fila is None:
                raise UsuarioError('La persona no existe.', 404)
            nombre_pila, prim_apell = fila

            nombre_usuario = _generar_nombre_usuario(cursor, nombre_pila, prim_apell)

            cursor.execute(
                '''
                INSERT INTO usuario (nombre, "contraseña", persona, estado, rol)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING num;
                ''',
                [nombre_usuario, contrasena, num_persona, estado, rol],
            )
            num_usuario = cursor.fetchone()[0]

        return {'num': num_usuario, 'nombre_usuario': nombre_usuario}

    @staticmethod
    def actualizar_usuario(num_usuario, nombre_pila, prim_apell, seg_apell, correo, rol, estado,
                            contrasena=None, contrasena_actual=None):
        with connection.cursor() as cursor:
            cursor.execute('SELECT persona, "contraseña" FROM usuario WHERE num = %s', [num_usuario])
            fila = cursor.fetchone()
            if fila is None:
                raise UsuarioError('El usuario no existe.', 404)
            num_persona, contrasena_guardada = fila

            if contrasena:
                if contrasena_actual != contrasena_guardada:
                    raise UsuarioError('La contraseña actual no es correcta.', 401)

            cursor.execute(
                '''
                UPDATE persona
                SET nombre_pila = %s, prim_apell = %s, seg_apell = %s, correo = %s
                WHERE num = %s
                ''',
                [nombre_pila, prim_apell, seg_apell, correo, num_persona],
            )

            if contrasena:
                cursor.execute(
                    'UPDATE usuario SET rol = %s, estado = %s, "contraseña" = %s WHERE num = %s',
                    [rol, estado, contrasena, num_usuario],
                )
            else:
                cursor.execute(
                    'UPDATE usuario SET rol = %s, estado = %s WHERE num = %s',
                    [rol, estado, num_usuario],
                )

        return num_usuario
