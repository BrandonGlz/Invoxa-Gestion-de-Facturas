from django.db import connection

# El contenedor de Postgres de desarrollo solo tiene el locale en_US.utf8 instalado
# (no hay es_MX.utf8/es_ES.utf8), así que "FMMonth" de VW_Grafica_Barras siempre
# devuelve el nombre del mes en inglés sin importar lc_time; se traduce acá en vez
# de en la vista/SQL.
MESES_EN_A_ES = {
    'January': 'Enero',
    'February': 'Febrero',
    'March': 'Marzo',
    'April': 'Abril',
    'May': 'Mayo',
    'June': 'Junio',
    'July': 'Julio',
    'August': 'Agosto',
    'September': 'Septiembre',
    'October': 'Octubre',
    'November': 'Noviembre',
    'December': 'Diciembre',
}

class KpiService:
    @staticmethod
    def get_kpi_facturas():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Dashboard_KPI";')
            
            columns = [col[0] for col in cursor.description]
            
            return [dict(zip(columns, row)) for row in cursor.fetchall()]
    
    @staticmethod
    def get_grafica_barras():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Grafica_Barras";')

            columns = [col[0] for col in cursor.description]

            filas = [dict(zip(columns, row)) for row in cursor.fetchall()]

            for fila in filas:
                mes_en = (fila.get('mes') or '').strip().capitalize()
                fila['mes'] = MESES_EN_A_ES.get(mes_en, fila['mes'])

            return filas
    
    @staticmethod
    def get_grafica_pastel():
        with connection.cursor() as cursor:
            cursor.execute('SELECT * FROM "VW_Grafica_Pastel";')

            columns = [col[0] for col in cursor.description]
            
            return [dict(zip(columns, row)) for row in cursor.fetchall()]
        