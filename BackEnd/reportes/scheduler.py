import logging

from core.scheduler import obtener_scheduler

logger = logging.getLogger(__name__)


def _tick():
    from reportes.services import ejecutar_programaciones_pendientes
    try:
        ejecutar_programaciones_pendientes()
    except Exception:
        logger.exception('[reportes.scheduler] Fallo revisando programaciones pendientes')


def iniciar():
    scheduler = obtener_scheduler()
    if scheduler.get_job('reportes_programados') is not None:
        return  # ya está registrado, no duplicar
    scheduler.add_job(_tick, 'interval', minutes=1, id='reportes_programados', max_instances=1)
    logger.info('[reportes.scheduler] Job registrado — revisa programaciones cada minuto.')
