import uuid
from decimal import Decimal

from django.db import connection


class SpFacturasService:
    @staticmethod
    def crear_factura(datos):
        factura_uuid = str(uuid.uuid4())

        with connection.cursor() as cursor:
            cursor.execute(
                """
                CALL sp_insertar_factura(
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
                );
                """,
                [
                    factura_uuid,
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

    @staticmethod
    def crear_concepto(descripcion):
        with connection.cursor() as cursor:
            cursor.execute(
                "INSERT INTO concepto (descripcion) VALUES (%s) RETURNING num;",
                [descripcion],
            )
            fila = cursor.fetchone()
        return fila[0] if fila else None

    @staticmethod
    def insertar_factura_concepto(factura, concepto, cantidad, precio_unitario, subtotal):
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO factura_concepto (factura, concepto, cantidad, precio_unitario, subtotal)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING num;
                """,
                [factura, concepto, cantidad, precio_unitario, subtotal],
            )
            fila = cursor.fetchone()
        return fila[0] if fila else None