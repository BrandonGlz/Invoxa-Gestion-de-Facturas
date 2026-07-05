from django.db import connection


class SpFacturasService:
    @staticmethod
    def crear_factura(datos):
        with connection.cursor() as cursor:
            cursor.execute(
                """
                CALL sp_insertar_factura(
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
                );
                """,
                [
                    datos.get("descripcion"),
                    datos.get("fecha_emision"),
                    datos.get("precio_unitario"),
                    datos.get("cantidad"),
                    datos.get("tasa_iva"),
                    datos.get("limite_pago"),
                    datos.get("proveedor"),
                    None,  
                    datos.get("comprobante"),  
                    datos.get("estado", "REC"),
                ],
            )

            fila = cursor.fetchone()
            num_generado = fila[0] if fila else None

        return {
            "num": num_generado,
            "mensaje": f"Factura {num_generado} insertada correctamente",
        }