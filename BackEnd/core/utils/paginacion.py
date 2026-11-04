"""
Paginación de los listados grandes (facturas, proveedores, usuarios).

Antes cada uno de esos endpoints hacía `SELECT * FROM "VW_..."` sin límite y
mandaba la tabla completa al navegador. Aquí se centraliza el esquema común:
la view lee `pagina`/`tamano_pagina` del query string y el service pide a la
vista de Postgres solo ese tramo con LIMIT/OFFSET.

El total de renglones sale de `COUNT(*) OVER()` en la misma consulta: la
función ventana se calcula antes del LIMIT, así que devuelve el total real sin
necesidad de un segundo viaje a la BD.

El historial NO usa esto: su listado es cronológico y pagina por cursor de
fecha (keyset), no por offset.
"""

from .db import dictfetchall

# Renglones por página cuando la petición no pide un tamaño concreto.
TAMANO_PAGINA_DEFECTO = 50

# Tope duro: sin él, `?tamano_pagina=999999` volvería a traer la tabla completa
# y la paginación no serviría de nada.
TAMANO_PAGINA_MAXIMO = 500

# Alias de la columna con el total; se quita de cada renglón antes de responder
# para que el JSON de la fila conserve exactamente las columnas de la vista.
_COLUMNA_TOTAL = 'total_registros'


class PaginacionInvalida(ValueError):
    """Parámetros de paginación mal formados; la view la traduce a un 400."""
    pass


def leer_parametros_paginacion(request):
    """
    Saca `pagina` y `tamano_pagina` del query string de un request de DRF y los
    valida. Devuelve la tupla (pagina, tamano_pagina) ya en int; lanza
    PaginacionInvalida si vienen con basura o fuera de rango.
    """
    pagina_bruta = request.GET.get('pagina', 1)
    tamano_bruto = request.GET.get('tamano_pagina', TAMANO_PAGINA_DEFECTO)

    try:
        pagina = int(pagina_bruta)
        tamano_pagina = int(tamano_bruto)
    except (TypeError, ValueError):
        raise PaginacionInvalida(
            'Los parámetros "pagina" y "tamano_pagina" deben ser números enteros.'
        )

    if pagina < 1:
        raise PaginacionInvalida('El parámetro "pagina" debe ser mayor o igual a 1.')
    if tamano_pagina < 1:
        raise PaginacionInvalida('El parámetro "tamano_pagina" debe ser mayor o igual a 1.')
    if tamano_pagina > TAMANO_PAGINA_MAXIMO:
        raise PaginacionInvalida(
            f'El parámetro "tamano_pagina" no puede ser mayor a {TAMANO_PAGINA_MAXIMO}.'
        )

    return pagina, tamano_pagina


def consultar_pagina(cursor, vista, columna_orden, pagina, tamano_pagina,
                     condiciones=None, parametros=None):
    """
    Trae una página de una vista de Postgres y devuelve el sobre estándar que
    consumen los componentes del frontend:

        {'resultados': [...], 'total': N, 'pagina': p,
         'tamano_pagina': t, 'hay_mas': bool}

    `vista` y `columna_orden` se interpolan en el SQL, así que SIEMPRE deben ser
    constantes del propio service — nunca valores que vengan del request.
    `columna_orden` acepta una sola columna ('num') o una expresión
    multi-columna ('prioridad, factura'); se pega tal cual al ORDER BY. El
    ORDER BY explícito es necesario aunque la vista ya traiga el suyo: Postgres
    no garantiza conservar el orden interno de una vista al envolverla, y sin
    orden estable el OFFSET repetiría o se saltaría renglones entre páginas.

    `condiciones` es una lista de fragmentos SQL con placeholders %s (p. ej.
    ['estado_codigo = %s']) que se unen con AND en una cláusula WHERE, y
    `parametros` son sus binds. Al igual que `vista` y `columna_orden`, esos
    fragmentos SIEMPRE los construye el propio service con constantes conocidas
    — NUNCA vienen del request; solo los valores en `parametros` proceden del
    request y viajan parametrizados. Sus binds van ANTES de
    [tamano_pagina, desplazamiento]. Con `condiciones=None` el SQL generado es
    idéntico al que había antes de agregar el filtro (retrocompatible).
    """
    desplazamiento = (pagina - 1) * tamano_pagina

    clausula_where = ''
    binds = list(parametros) if parametros else []
    if condiciones:
        clausula_where = 'WHERE ' + ' AND '.join(condiciones)

    cursor.execute(
        f'''
        SELECT *, COUNT(*) OVER() AS {_COLUMNA_TOTAL}
        FROM "{vista}"
        {clausula_where}
        ORDER BY {columna_orden}
        LIMIT %s OFFSET %s;
        ''',
        binds + [tamano_pagina, desplazamiento],
    )
    filas = dictfetchall(cursor)

    total = filas[0][_COLUMNA_TOTAL] if filas else 0
    for fila in filas:
        fila.pop(_COLUMNA_TOTAL, None)

    return {
        'resultados': filas,
        'total': total,
        'pagina': pagina,
        'tamano_pagina': tamano_pagina,
        'hay_mas': desplazamiento + len(filas) < total,
    }
