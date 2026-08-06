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
