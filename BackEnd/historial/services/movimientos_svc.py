from django.db import connection, connections


TITULOS_POR_TIPO = {
    'REC': 'Factura recibida',
    'AUT': 'Autorización de factura',
    'REA': 'Rechazo de factura',
    'PAG': 'Pago de factura',
    'MOD': 'Modificación de factura',
}


class HistorialMovimientoService:
    @staticmethod
    def registrar_movimiento(tipo, descripcion, factura_num, num_usuario=None):
        """
        Inserta un renglón en la bitácora de movimientos de facturas (bd
        invoxa_movimientos_db, ver database_movimientos/). Es una escritura
        secundaria a la operación real sobre la factura: si falla (o la bd de
        movimientos no está arriba) no debe tumbar esa operación, así que aquí
        se atrapa cualquier error en vez de dejarlo propagar a quien llama.
        """
        try:
            proveedor_nombre = 'Proveedor no encontrado'
            with connection.cursor() as cursor:
                cursor.execute(
                    '''
                    SELECT p.nombre
                    FROM factura f
                    INNER JOIN proveedor p ON p.num = f.proveedor
                    WHERE f.num = %s
                    ''',
                    [factura_num],
                )
                fila = cursor.fetchone()
                if fila:
                    proveedor_nombre = fila[0]

            usuario_nombre = 'Sistema'
            if num_usuario:
                with connection.cursor() as cursor:
                    cursor.execute(
                        '''
                        SELECT per.nombre_pila || ' ' || per.prim_apell
                        FROM usuario u
                        INNER JOIN persona per ON per.num = u.persona
                        WHERE u.num = %s
                        ''',
                        [num_usuario],
                    )
                    fila = cursor.fetchone()
                    if fila:
                        usuario_nombre = fila[0]

            titulo = TITULOS_POR_TIPO.get(tipo, tipo)

            with connections['movimientos'].cursor() as cursor:
                cursor.execute(
                    '''
                    INSERT INTO movimiento_factura
                        (tipo, titulo, descripcion, factura_num, proveedor_nombre, usuario_num, usuario_nombre)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    ''',
                    [tipo, titulo, descripcion, factura_num, proveedor_nombre, num_usuario or None, usuario_nombre],
                )
        except Exception as e:
            print(f'No se pudo registrar el movimiento de historial: {e}')
