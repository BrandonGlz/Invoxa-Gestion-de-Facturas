import unicodedata

from django.db import connection

from core.errores import ServiceError
from core.utils.db import dictfetchall
from core.utils.contrasenas import hashear_contrasena, verificar_contrasena
from core.utils.validacion import limpiar_texto


class UsuarioError(ServiceError):
    pass


# Topes reales de las columnas de PERSONA en create.sql: nombre_pila,
# prim_apell y seg_apell son VARCHAR(20); correo es VARCHAR(50). Los cuatro son
# NOT NULL.
MAX_LEN_PERSONA = {
    'nombre_pila': 20,
    'prim_apell': 20,
    'seg_apell': 20,
    'correo': 50,
}


def _validar_datos_persona(nombre_pila, prim_apell, seg_apell, correo):
    """
    Normaliza los cuatro campos de PERSONA y devuelve la tupla ya limpia.
    Traduce el ValueError de limpiar_texto a UsuarioError para que la view
    responda 400 con el mensaje, en vez de 500.
    """
    valores = {
        'nombre_pila': nombre_pila,
        'prim_apell': prim_apell,
        'seg_apell': seg_apell,
        'correo': correo,
    }

    limpios = {}
    for campo, valor in valores.items():
        try:
            limpios[campo] = limpiar_texto(valor, max_len=MAX_LEN_PERSONA[campo], campo=campo)
        except ValueError as exc:
            raise UsuarioError(str(exc), 400) from exc
        if limpios[campo] is None:
            raise UsuarioError(f'El campo "{campo}" no puede estar vacío.', 400)

    return (limpios['nombre_pila'], limpios['prim_apell'],
            limpios['seg_apell'], limpios['correo'])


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
            filas = dictfetchall(cursor)
            return filas[0] if filas else None

    @staticmethod
    def crear_persona(nombre_pila, prim_apell, seg_apell, correo):
        nombre_pila, prim_apell, seg_apell, correo = _validar_datos_persona(
            nombre_pila, prim_apell, seg_apell, correo,
        )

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

            # La contraseña la puso un admin, no el dueño de la cuenta: se
            # guarda hasheada y se marca para cambio obligatorio en su primer
            # login.
            cursor.execute(
                '''
                INSERT INTO usuario (nombre, "contraseña", persona, estado, rol, debe_cambiar_contrasena)
                VALUES (%s, %s, %s, %s, %s, TRUE)
                RETURNING num;
                ''',
                [nombre_usuario, hashear_contrasena(contrasena), num_persona, estado, rol],
            )
            num_usuario = cursor.fetchone()[0]

        return {'num': num_usuario, 'nombre_usuario': nombre_usuario}

    @staticmethod
    def actualizar_usuario(num_usuario, nombre_pila, prim_apell, seg_apell, correo, rol, estado,
                            contrasena=None, contrasena_actual=None):
        # Solo los datos de PERSONA pasan por aquí; la contraseña sigue su
        # propio camino (verificación + hasheo) más abajo, sin tocar.
        nombre_pila, prim_apell, seg_apell, correo = _validar_datos_persona(
            nombre_pila, prim_apell, seg_apell, correo,
        )

        with connection.cursor() as cursor:
            cursor.execute('SELECT persona, "contraseña" FROM usuario WHERE num = %s', [num_usuario])
            fila = cursor.fetchone()
            if fila is None:
                raise UsuarioError('El usuario no existe.', 404)
            num_persona, contrasena_guardada = fila

            if contrasena:
                if not verificar_contrasena(contrasena_actual, contrasena_guardada):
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
                # Igual que en el alta: la contraseña la fijo un admin, asi que
                # se guarda hasheada y se fuerza el cambio en el siguiente login.
                contrasena_hash = hashear_contrasena(contrasena)
                cursor.execute(
                    'UPDATE usuario SET rol = %s, estado = %s, "contraseña" = %s, '
                    'debe_cambiar_contrasena = TRUE WHERE num = %s',
                    [rol, estado, contrasena_hash, num_usuario],
                )
            else:
                cursor.execute(
                    'UPDATE usuario SET rol = %s, estado = %s WHERE num = %s',
                    [rol, estado, num_usuario],
                )

        return num_usuario
