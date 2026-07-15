from django.core.management.base import BaseCommand

from reportes.services import ejecutar_programaciones_pendientes


class Command(BaseCommand):
    help = "Revisa y dispara las programaciones de reportes pendientes de hoy."

    def handle(self, *args, **options):
        ejecutar_programaciones_pendientes()
        self.stdout.write(self.style.SUCCESS('Revisión de programaciones completada.'))
