from datetime import timedelta

from django.db import connection

from core.utils.db import dictfetchall

from .notificaciones_svc import crear_notificacion

# Quienes procesan el pago: destinatarios de los avisos de vencimiento.
ROLES_VENCIMIENTO = ['ADM', 'CPP']


def generar_notificaciones_vencimiento(hoy, umbral_dias=7):
    """
    'Próximas a vencer' (dentro de la ventana de umbral_dias): se notifican
    UNA SOLA VEZ por factura (se filtra con NOT EXISTS contra notificaciones
    ya creadas de tipo VENCE_PRONTO para esa factura).

    'Vencidas' (limite_pago ya pasado): se notifican una vez por día real. La
    factura se sigue avisando día a día mientras siga sin pagarse/rechazarse
    (decisión de producto ya tomada), pero no se duplica dentro del mismo día
    aunque el proceso se reinicie varias veces.

    No se usa estado='VEN': ningún código del proyecto asigna ese estado hoy,
    así que el cálculo es por fecha (limite_pago) contra estados que NO
    cierran el ciclo de pago (PAG, REA).
    """
    limite_proximo = hoy + timedelta(days=umbral_dias)

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT f.num, f.limite_pago, p.nombre AS proveedor_nombre
            FROM factura f
            JOIN proveedor p ON p.num = f.proveedor
            WHERE f.estado NOT IN ('PAG', 'REA')
              AND f.limite_pago BETWEEN %s AND %s
              AND NOT EXISTS (
                  SELECT 1 FROM notificacion n
                  WHERE n.tipo = 'VENCE_PRONTO' AND n.referencia_num = f.num
              )
            """,
            [hoy, limite_proximo],
        )
        proximas = dictfetchall(cursor)

        cursor.execute(
            """
            SELECT f.num, f.limite_pago, p.nombre AS proveedor_nombre
            FROM factura f
            JOIN proveedor p ON p.num = f.proveedor
            WHERE f.estado NOT IN ('PAG', 'REA')
              AND f.limite_pago < %s
              AND NOT EXISTS (
                  SELECT 1 FROM notificacion n
                  WHERE n.tipo = 'VENCE' AND n.referencia_num = f.num
                    AND n.fecha::date = %s
              )
            """,
            [hoy, hoy],
        )
        vencidas = dictfetchall(cursor)

    for f in proximas:
        crear_notificacion(
            'VENCE_PRONTO', 'Factura próxima a vencer',
            f'La factura {f["num"]} de {f["proveedor_nombre"]} vence el {f["limite_pago"]}.',
            'facturas', f['num'], roles=ROLES_VENCIMIENTO,
        )

    for f in vencidas:
        crear_notificacion(
            'VENCE', 'Factura vencida',
            f'La factura {f["num"]} de {f["proveedor_nombre"]} venció el {f["limite_pago"]}.',
            'facturas', f['num'], roles=ROLES_VENCIMIENTO,
        )
