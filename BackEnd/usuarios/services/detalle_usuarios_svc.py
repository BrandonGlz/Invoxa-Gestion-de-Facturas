from django.db import connection

from core.utils.paginacion import TAMANO_PAGINA_DEFECTO, consultar_pagina

class UsuariosDetalleService:
    @staticmethod
    def get_usuarios_detalle(pagina=1, tamano_pagina=TAMANO_PAGINA_DEFECTO):
        """
        Página del listado de usuarios; mismo sobre paginado que facturas.
        Ordena por "num", igual que la vista.
        """
        with connection.cursor() as cursor:
            return consultar_pagina(
                cursor, 'VW_Usuarios_Detalle_List', 'num', pagina, tamano_pagina,
            )
