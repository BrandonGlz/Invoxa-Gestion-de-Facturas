from django.apps import AppConfig


class ReportesConfig(AppConfig):
    name = 'reportes'

    def ready(self):
        import os
        import sys

        if 'runserver' not in sys.argv:
            return

        # Evita que el autoreloader de runserver arranque el scheduler dos veces.
        if os.environ.get('RUN_MAIN') != 'true':
            return

        from . import scheduler
        scheduler.iniciar()
