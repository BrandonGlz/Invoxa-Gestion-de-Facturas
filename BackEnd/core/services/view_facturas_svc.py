from django.db import connection

class FacturasService:
    @staticmethod
    def get_facturas():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Facturas";')
            
            columns = [col[0] for col in cursor.description]
            
            return [dict(zip(columns, row)) for row in cursor.fetchall()]
    @staticmethod
    def get_list_proveedores():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Proveedores_List";')

            columns = [col[0] for col in cursor.description]

            return [dict(zip(columns, row)) for row in cursor.fetchall()]

    @staticmethod
    def get_factura_detalle(num):
        """
        Devuelve el detalle completo de una factura para el modal de "ver factura":
        datos generales + emisor (proveedor con su RFC y un correo de contacto) +
        conceptos + banderas de archivos (tiene_pdf / tiene_xml).

        Devuelve None si la factura no existe.

        El receptor no se almacena en la BD (Invoxa es el receptor fijo del CFDI),
        por lo que se devuelve como None y el frontend lo muestra vacío.
        """
        with connection.cursor() as cursor:
            # Encabezado + emisor + banderas de archivos.
            # El correo del emisor es 1:N (un proveedor puede tener varios contactos
            # o ninguno), así que se toma el primero; puede venir NULL.
            cursor.execute(
                """
                SELECT
                    f.num,
                    f.fecha_emision,
                    f.limite_pago,
                    f.total,
                    f.sub_total,
                    f.iva,
                    e.descripcion AS estado,
                    p.nombre AS emisor_nombre,
                    p.rfc    AS emisor_rfc,
                    (SELECT c.correo FROM contacto c
                        WHERE c.proveedor = p.num
                        ORDER BY c.num LIMIT 1) AS emisor_correo,
                    (f.factura_pdf IS NOT NULL) AS tiene_pdf,
                    (f.factura_xml IS NOT NULL) AS tiene_xml
                FROM factura f
                INNER JOIN proveedor p    ON f.proveedor = p.num
                INNER JOIN edo_factura e  ON f.estado = e.codigo
                WHERE f.num = %s
                """,
                [num],
            )
            fila = cursor.fetchone()
            if fila is None:
                return None

            columnas = [col[0] for col in cursor.description]
            detalle = dict(zip(columnas, fila))

            # Conceptos (renglones) de la factura.
            cursor.execute(
                """
                SELECT
                    fc.cantidad,
                    co.descripcion,
                    fc.precio_unitario,
                    fc.subtotal AS importe
                FROM factura_concepto fc
                INNER JOIN concepto co ON co.num = fc.concepto
                WHERE fc.factura = %s
                ORDER BY fc.num
                """,
                [num],
            )
            columnas_conceptos = [col[0] for col in cursor.description]
            detalle["conceptos"] = [
                dict(zip(columnas_conceptos, row)) for row in cursor.fetchall()
            ]

        detalle["receptor"] = None
        return detalle