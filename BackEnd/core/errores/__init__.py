"""
Manejo de errores compartido por todas las apps.

Unifica en un solo paquete lo que antes vivía partido en dos archivos con
nombres casi iguales (`core/errors.py` en inglés y `core/utils/errores.py` en
español), que era una fuente constante de confusión al importar.

Los dos lados del manejo de errores:

- `excepciones.py` — `ServiceError`: errores de NEGOCIO que levanta la capa de
  services. La view los atrapa y responde con `.status` (400-403) y `.mensaje`,
  que sí es un texto legítimo para el cliente.
- `respuestas.py` — `respuesta_error_interno`: el 500 GENÉRICO para un
  `except Exception` no previsto. Loguea la traza real en el servidor y nunca
  expone el detalle al cliente.

La regla es esa: 500 = mensaje genérico, 400-403 = mensaje de negocio.

Se importa siempre desde la raíz del paquete, no del archivo:

    from core.errores import ServiceError, respuesta_error_interno
"""

from .excepciones import ServiceError
from .respuestas import MENSAJE_ERROR_INTERNO, respuesta_error_interno

__all__ = [
    'ServiceError',
    'MENSAJE_ERROR_INTERNO',
    'respuesta_error_interno',
]
