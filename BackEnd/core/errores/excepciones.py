"""
Excepciones de negocio de la capa de services.

Toda regla de negocio que falle levanta una `ServiceError` (o una subclase por
app: `CargaXmlError`, `PagoError`, `PerfilError`, `ProveedorError`, …). La view
la atrapa y traduce `.mensaje` + `.status` directo a la Response HTTP, sin
inventar el código de estado en la capa de presentación.
"""


class ServiceError(Exception):
    """
    Excepción base para errores de negocio en la capa de services. Las views
    la capturan (o alguna subclase específica de su app) y traducen
    `.mensaje` + `.status` directo a la Response HTTP.
    """
    def __init__(self, mensaje, status=400):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.status = status
