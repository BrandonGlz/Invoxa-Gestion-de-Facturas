"""
Respuestas HTTP estándar para errores internos no controlados.

Complementa a `excepciones.py`: ahí viven los errores de negocio (400-403, con
mensaje legítimo para el cliente); aquí vive el 500 genérico, que nunca revela
el detalle real de la excepción.
"""

from rest_framework.response import Response
from rest_framework import status

# Mensaje genérico que ve el cliente ante cualquier error interno no esperado.
# No revela detalle alguno del sistema.
MENSAJE_ERROR_INTERNO = (
    'Ocurrió un error interno. Intenta de nuevo; '
    'si el problema persiste, contacta a soporte.'
)


def respuesta_error_interno(logger, contexto):
    """
    Construye la Response 500 para un `except Exception` genérico.

    Registra la traza completa del error real en el log del servidor
    (`logger.exception(contexto)`) y devuelve al cliente una Response con
    status 500 y un mensaje GENÉRICO en español, sin el detalle de la
    excepción.

    El detalle nunca viaja al cliente a propósito: `str(e)` puede exponer
    estructura interna del sistema (nombres de tablas o columnas, rutas de
    archivos, fragmentos de SQL), información que un atacante podría usar. El
    diagnóstico queda en el log del servidor, no en la respuesta HTTP.

    Uso uniforme en las views:

        except Exception:
            return respuesta_error_interno(logger, '[app.vista] contexto')

    donde `logger = logging.getLogger(__name__)` en el módulo de la view.
    """
    logger.exception(contexto)
    return Response(
        {'error': MENSAJE_ERROR_INTERNO},
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
