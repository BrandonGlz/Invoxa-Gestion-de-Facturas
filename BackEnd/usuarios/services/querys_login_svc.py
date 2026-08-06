from django.db import connection

from core.utils.db import dictfetchall

class LoginService:
    @staticmethod
    def validar_credenciales(nombre, contrasena):
        with connection.cursor() as cursor:
            query = '''
                SELECT
                    u.num,
                    u.nombre AS usuario,
                    p.nombre_pila,
                    p.prim_apell,
                    p.seg_apell,
                    p.correo,
                    r.descripcion AS rol
                FROM usuario u
                INNER JOIN persona p ON u.persona = p.num
                INNER JOIN rol r ON u.rol = r.codigo
                WHERE u.nombre = %s AND u."contraseña" = %s AND u.estado = 'HAB';
            '''
            cursor.execute(query, [nombre, contrasena])
            return dictfetchall(cursor)

    @staticmethod
    def registrar_acceso(num_usuario):
        with connection.cursor() as cursor:
            cursor.execute('UPDATE usuario SET ultimo_acceso = NOW() WHERE num = %s', [num_usuario])

    @staticmethod
    def validar_correo(correo):
        with connection.cursor() as cursor:
            query = 'SELECT num FROM PERSONA WHERE correo = %s;'
            cursor.execute(query, [correo])
            
            if cursor.description:
                return dictfetchall(cursor)
            return []
        
