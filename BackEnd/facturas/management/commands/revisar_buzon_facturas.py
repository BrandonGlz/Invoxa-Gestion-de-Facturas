from django.core.management.base import BaseCommand

from facturas.services import procesar_bandeja_entrada


class Command(BaseCommand):
    help = "Revisa la bandeja de entrada IMAP y procesa los XML de facturas adjuntos."

    def handle(self, *args, **options):
        procesar_bandeja_entrada()
        self.stdout.write(self.style.SUCCESS('Revisión del buzón de facturas completada.'))
