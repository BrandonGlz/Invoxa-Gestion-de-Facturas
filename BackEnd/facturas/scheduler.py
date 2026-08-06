import logging

from core.scheduler import obtener_scheduler

logger = logging.getLogger(__name__)


def _tick():
    from .services import procesar_bandeja_entrada
    try:
        procesar_bandeja_entrada()
    except Exception:
        logger.exception('[facturas.scheduler] Fallo revisando el buzón de facturas.')


def iniciar():
    scheduler = obtener_scheduler()
    if scheduler.get_job('ingesta_correo_facturas') is not None:
        return  # ya está registrado, no duplicar
    scheduler.add_job(_tick, 'interval', minutes=1, id='ingesta_correo_facturas', max_instances=1)
    logger.info('[facturas.scheduler] Job registrado — revisa el correo de facturas cada minuto.')
