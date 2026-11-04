from django.db import connection

from core.utils.paginacion import TAMANO_PAGINA_DEFECTO, consultar_pagina

class SucursalesDetalleService:
    @staticmethod
    def get_sucursales_detalle(pagina=1, tamano_pagina=TAMANO_PAGINA_DEFECTO):
        """
        Página del listado de sucursales; mismo sobre paginado que proveedores.
        Ordena por "num", igual que la vista.
        """
        with connection.cursor() as cursor:
            return consultar_pagina(
                cursor, 'VW_Sucursales_Detalle_List', 'num', pagina, tamano_pagina,
            )
