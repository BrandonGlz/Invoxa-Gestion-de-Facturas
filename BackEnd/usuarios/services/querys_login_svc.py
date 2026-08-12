from django.db import connection

from core.utils.db import dictfetchall
from core.utils.contrasenas import verificar_contrasena, hashear_contrasena, es_hash_valido

class LoginService:
    # Bloqueo de login por intentos (M4): a partir del intento numero
    # MAX_INTENTOS_LOGIN fallido, la cuenta queda bloqueada durante
    # VENTANA_BLOQUEO_MINUTOS contados desde el ultimo intento. El contador se
    # borra en cuanto hay un login exitoso.
    MAX_INTENTOS_LOGIN = 5
    VENTANA_BLOQUEO_MINUTOS = 15

    @staticmethod
    def validar_credenciales(nombre, contrasena):
        # La contraseña ya no se compara en el WHERE: al estar hasheada, la
        # comparacion tiene que hacerse en Python (cada hash lleva su sal).
        with connection.cursor() as cursor:
            query = '''
                SELECT
                    u.num,
                    u.nombre AS usuario,
                    u."contraseña" AS contrasena_guardada,
                    u.debe_cambiar_contrasena,
                    p.nombre_pila,
                    p.prim_apell,
                    p.seg_apell,
                    p.correo,
                    r.descripcion AS rol,
                    r.codigo AS rol_codigo
                FROM usuario u
                INNER JOIN persona p ON u.persona = p.num
                INNER JOIN rol r ON u.rol = r.codigo
                WHERE u.nombre = %s AND u.estado = 'HAB';
            '''
            cursor.execute(query, [nombre])
            filas = dictfetchall(cursor)

        if not filas:
            return []

        fila = filas[0]
        # El hash nunca sale de este service: se saca del dict antes de que la
        # view lo devuelva al frontend.
        contrasena_guardada = fila.pop('contrasena_guardada')

        if not verificar_contrasena(contrasena, contrasena_guardada):
            return []

        # Migracion perezosa: si la contraseña seguia en texto plano y
        # coincidio, se re-hashea ahora mismo y se conserva la marca de
        # "debe cambiar contraseña" (ya viene en TRUE desde migrate.sql).
        if not es_hash_valido(contrasena_guardada):
            with connection.cursor() as cursor:
                cursor.execute(
                    'UPDATE usuario SET "contraseña" = %s WHERE num = %s',
                    [hashear_contrasena(contrasena), fila['num']],
                )

        return [fila]

    @staticmethod
    def registrar_acceso(num_usuario):
        with connection.cursor() as cursor:
            cursor.execute('UPDATE usuario SET ultimo_acceso = NOW() WHERE num = %s', [num_usuario])

    @staticmethod
    def resolver_num_por_nombre(nombre):
        # El bloqueo se lleva por num de usuario, no por el nombre tecleado, y
        # tiene que resolverse ANTES de validar credenciales. No filtra por
        # estado = 'HAB' a proposito: una cuenta deshabilitada tambien puede ser
        # blanco de fuerza bruta y conviene contarle los intentos.
        with connection.cursor() as cursor:
            cursor.execute('SELECT num FROM usuario WHERE nombre = %s', [nombre])
            fila = cursor.fetchone()
            return fila[0] if fila else None

    @staticmethod
    def esta_bloqueado(num_usuario):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT intentos, ultimo FROM login_intentos
                WHERE num_usuario = %s
                  AND intentos >= %s
                  AND ultimo > NOW() - make_interval(mins => %s);
                ''',
                [num_usuario, LoginService.MAX_INTENTOS_LOGIN, LoginService.VENTANA_BLOQUEO_MINUTOS],
            )
            return cursor.fetchone() is not None

    @staticmethod
    def registrar_intento_fallido(num_usuario):
        # El ON CONFLICT se apoya en el indice unico uq_login_intentos_usuario
        # (migrate.sql, seccion 3): un solo renglon por usuario.
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                INSERT INTO login_intentos (num_usuario, intentos, ultimo)
                VALUES (%s, 1, NOW())
                ON CONFLICT (num_usuario)
                DO UPDATE SET intentos = login_intentos.intentos + 1, ultimo = NOW();
                ''',
                [num_usuario],
            )

    @staticmethod
    def resetear_intentos(num_usuario):
        with connection.cursor() as cursor:
            cursor.execute('DELETE FROM login_intentos WHERE num_usuario = %s', [num_usuario])

    @staticmethod
    def validar_correo(correo):
        with connection.cursor() as cursor:
            query = 'SELECT num FROM PERSONA WHERE correo = %s;'
            cursor.execute(query, [correo])
            
            if cursor.description:
                return dictfetchall(cursor)
            return []
        
