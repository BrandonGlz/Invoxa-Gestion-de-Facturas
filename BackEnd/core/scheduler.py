import logging

from apscheduler.schedulers.background import BackgroundScheduler

logger = logging.getLogger(__name__)

_scheduler = None


def obtener_scheduler():
    """Devuelve el BackgroundScheduler compartido del proceso, arrancándolo la
    primera vez que se pide. Todas las apps que necesiten tareas periódicas
    (reportes, facturas, ...) registran sus jobs aquí en vez de crear su
    propia instancia — un solo pool de hilos para todo el proceso."""
    global _scheduler
    if _scheduler is None:
        _scheduler = BackgroundScheduler(daemon=True)
        _scheduler.start()
        logger.info('[core.scheduler] BackgroundScheduler compartido iniciado.')
    return _scheduler
