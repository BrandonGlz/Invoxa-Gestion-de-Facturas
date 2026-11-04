from django.db import connection

from core.utils.db import dictfetchall
from core.utils.paginacion import TAMANO_PAGINA_DEFECTO, consultar_pagina

# Estados válidos por los que se puede filtrar el listado. Es lista blanca: si
# el `estado` recibido no está aquí, se ignora y no se filtra. Los códigos son
# los de EDO_FACTURA y coinciden con la columna estado_codigo de VW_Facturas.
ESTADOS_VALIDOS = {'REC', 'AUT', 'REA', 'PAG'}


class FacturasService:
    @staticmethod
    def get_facturas(pagina=1, tamano_pagina=TAMANO_PAGINA_DEFECTO, estado=None):
        """
        Página del listado de facturas. Devuelve el sobre de consultar_pagina
        ({'resultados', 'total', 'pagina', 'tamano_pagina', 'hay_mas'}); el
        frontend va concatenando las páginas.

        Si `estado` es uno de ESTADOS_VALIDOS, la página se filtra en la BD por
        ese estado (no en el cliente): así el filtro cubre TODAS las facturas,
        no solo las 50 de la primera página. Cualquier otro valor (None, vacío o
        desconocido) no filtra y devuelve todos los estados.

        El listado ordena por 'prioridad, factura' (Recibidas primero); ambas
        columnas las trae VW_Facturas ('factura' es el alias de f.num).
        """
        condiciones = None
        parametros = None
        if estado in ESTADOS_VALIDOS:
            condiciones = ['estado_codigo = %s']
            parametros = [estado]

        with connection.cursor() as cursor:
            return consultar_pagina(
                cursor, 'VW_Facturas', 'prioridad, factura', pagina, tamano_pagina,
                condiciones, parametros,
            )

    @staticmethod
    def get_factura_detalle(num):
        """
        Devuelve el detalle completo de una factura para el modal de "ver factura":
        datos generales + emisor (proveedor con su RFC y un correo de contacto) +
        receptor + conceptos + banderas de archivos (tiene_pdf / tiene_xml).

        Devuelve None si la factura no existe.

        El receptor no se guarda por factura porque Invoxa es siempre el mismo
        (receptor fijo del CFDI): sale de CONFIGURACION_SISTEMA, en claves planas
        (receptor_nombre / receptor_rfc / receptor_correo) igual que las del emisor.
        """
        with connection.cursor() as cursor:
            # Encabezado + emisor + banderas de archivos.
            # El correo del emisor es 1:N (un proveedor puede tener varios contactos
            # o ninguno), así que se toma el primero; puede venir NULL.
            # Los datos del pago (quién lo capturó y la justificación del monto)
            # van por LEFT JOIN: la factura puede no tener comprobante todavía.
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
                    (f.factura_xml IS NOT NULL) AS tiene_xml,
                    (f.comprobante IS NOT NULL) AS tiene_comprobante,
                    (per_pago.nombre_pila || ' ' || per_pago.prim_apell) AS pago_usuario_nombre,
                    cp.justificacion AS pago_justificacion
                FROM factura f
                INNER JOIN proveedor p     ON f.proveedor = p.num
                INNER JOIN edo_factura e   ON f.estado = e.codigo
                LEFT JOIN comp_pago cp     ON cp.num = f.comprobante
                LEFT JOIN usuario u_pago   ON u_pago.num = cp.num_usuario
                LEFT JOIN persona per_pago ON per_pago.num = u_pago.persona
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
            detalle["conceptos"] = dictfetchall(cursor)

            # Receptor: siempre la empresa, tomada del renglón único de
            # configuración del sistema.
            cursor.execute(
                "SELECT razon_social, rfc, correo FROM configuracion_sistema ORDER BY num LIMIT 1;"
            )
            fila_receptor = cursor.fetchone()

        detalle["receptor_nombre"] = fila_receptor[0] if fila_receptor else None
        detalle["receptor_rfc"] = fila_receptor[1] if fila_receptor else None
        detalle["receptor_correo"] = fila_receptor[2] if fila_receptor else None
        return detalle
