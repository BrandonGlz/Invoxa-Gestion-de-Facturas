import logging
from datetime import date, datetime

from core.scheduler import obtener_scheduler

logger = logging.getLogger(__name__)


def _tick():
    from .services import generar_notificaciones_vencimiento
    try:
        generar_notificaciones_vencimiento(date.today())
    except Exception:
        logger.exception('[notificaciones.scheduler] Fallo generando notificaciones de vencimiento.')


def iniciar():
    scheduler = obtener_scheduler()
    if scheduler.get_job('notificaciones_vencimiento') is not None:
        return  # ya está registrado, no duplicar
    # next_run_time explícito: un job 'interval' de 24 horas no corre al
    # registrarse, sino recién 24 horas después de arrancar el proceso. Como el
    # servidor se reinicia mucho más seguido que eso (el autoreloader de
    # runserver lo reinicia con cada cambio de archivo), sin esto la revisión de
    # vencimientos no llegaba a ejecutarse nunca. Los otros dos jobs del
    # proyecto no lo necesitan porque su intervalo es de un minuto.
    scheduler.add_job(
        _tick, 'interval', hours=24, id='notificaciones_vencimiento',
        max_instances=1, next_run_time=datetime.now(),
    )
    logger.info('[notificaciones.scheduler] Job registrado — revisa vencimientos cada 24 horas.')
