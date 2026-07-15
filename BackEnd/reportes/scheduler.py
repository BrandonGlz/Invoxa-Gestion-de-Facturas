import logging

from apscheduler.schedulers.background import BackgroundScheduler

logger = logging.getLogger(__name__)

_scheduler = None


def _tick():
    from reportes.services import ejecutar_programaciones_pendientes
    try:
        ejecutar_programaciones_pendientes()
    except Exception:
        logger.exception('[reportes.scheduler] Fallo revisando programaciones pendientes')


def iniciar():
    global _scheduler
    if _scheduler is not None:
        return  # ya está corriendo, no duplicar

    _scheduler = BackgroundScheduler(daemon=True)
    _scheduler.add_job(_tick, 'interval', minutes=1, id='reportes_programados', max_instances=1)
    _scheduler.start()
    logger.info('[reportes.scheduler] Iniciado — revisa programaciones cada minuto.')
