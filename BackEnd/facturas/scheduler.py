import logging

from apscheduler.schedulers.background import BackgroundScheduler

logger = logging.getLogger(__name__)

_scheduler = None


def _tick():
    from .services import procesar_bandeja_entrada
    try:
        procesar_bandeja_entrada()
    except Exception:
        logger.exception('[facturas.scheduler] Fallo revisando el buzón de facturas.')


def iniciar():
    global _scheduler
    if _scheduler is not None:
        return  # ya está corriendo, no duplicar

    _scheduler = BackgroundScheduler(daemon=True)
    _scheduler.add_job(_tick, 'interval', minutes=1, id='ingesta_correo_facturas', max_instances=1)
    _scheduler.start()
    logger.info('[facturas.scheduler] Iniciado — revisa el correo de facturas cada minuto.')
