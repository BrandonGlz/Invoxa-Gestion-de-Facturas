// Modal de generación/programación de reportes. Un solo componente para los
// DOS modales del módulo (el engrane "Configuración", nivel sistema, y
// "+ Generar", nivel personal) parametrizado por `nivel` — portado de
// configurarModalGeneracion(prefijo) en
// OldFrontEnd/Components/reportes/Methods/reportes.js, que ya compartía la
// misma función para "config" y "generar" con un prefijo de ids.
//
// Decisiones de UI deliberadas que se conservan tal cual (no simplificar):
//   - El rango mensual usa 4 <select> (día/mes de "Desde" y "Hasta"), no
//     <input type="date">: no hay año que capturar, es una plantilla día/mes
//     que se repite cada ciclo.
//   - La hora de las programaciones usa 3 <select> propios (hora 1-12,
//     minutos de 5 en 5, AM/PM), no <input type="time">: su formato 12h/24h
//     depende del navegador y no se puede forzar de forma confiable.
//   - "Diaria o semanal" y "Mensual" son mutuamente excluyentes.
//   - La validación del rango (máx. 1 mes de diferencia) se hace aquí Y
//     TAMBIÉN en el backend (_validar_rango_un_mes) — intencional.
//   - El checkbox "Generar también un reporte ahora" (prop
//     `permitirGenerarAhora`) SOLO existe en el modal personal: al marcarlo
//     aparece un bloque de rango igual al de Mensual, y al confirmar se
//     disparan 2 llamadas en orden (programar, luego generar); si la
//     generación falla la programación NO se revierte.
import { useEffect, useMemo, useState } from 'react';
import { obtener, enviar } from '../../servicios/api.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import { useSesion } from '../../hooks/useSesion.js';
import Modal from '../../componentes/Modal.jsx';
import {
    DIAS_SEMANA,
    obtenerNumeroProveedor,
    obtenerNombreProveedor,
    opcionesDia,
    opcionesMes,
    opcionesHora12,
    opcionesMinuto,
    valoresPorDefectoRango,
    validarRangoMensual,
    hora24Desde12,
    formatearHora12,
    redondearMinuto,
    capitalizar,
} from './utilidadesReportes.js';

function valoresIniciales() {
    return {
        chkDiariaSemanal: false,
        chkMensual: false,
        frecuencia: 'diaria',
        diaEjecucion: '',
        horaH: 8,
        horaM: 0,
        horaAmPm: 'AM',
        rangoMensual: valoresPorDefectoRango(),
        chkGenerarAhora: false,
        rangoAhora: valoresPorDefectoRango(),
    };
}

export default function ModalGeneracion({
    abierto,
    onCerrar,
    nivel, // 'sistema' | 'personal'
    titulo,
    subtitulo,
    endpointGenerar,
    endpointProgramar,
    proveedores,
    permitirGenerarAhora,
    onExito,
}) {
    const { sesion } = useSesion();

    // 'cargando' mientras se consulta si ya hay una programación activa,
    // 'resumen' si la hay (con botón Editar), 'formulario' en cualquier otro
    // caso (sin programación previa, o el usuario pidió editar).
    const [vista, setVista] = useState('cargando');
    const [programacionActual, setProgramacionActual] = useState(null);
    const [form, setForm] = useState(valoresIniciales);
    const [seleccion, setSeleccion] = useState(new Set());
    const [guardando, setGuardando] = useState(false);

    function actualizarForm(cambios) {
        setForm((f) => ({ ...f, ...cambios }));
    }

    function reiniciarFormulario() {
        setForm(valoresIniciales());
        setSeleccion(new Set(proveedores.map((p) => String(obtenerNumeroProveedor(p)))));
    }

    function precargarDesdeProgramacion(programacion) {
        const [horaStr, minutoStr] = (programacion.hora || '08:00').split(':');
        const hora24 = parseInt(horaStr, 10);
        const ampm = hora24 >= 12 ? 'PM' : 'AM';
        const hora12 = hora24 % 12 || 12;

        setForm({
            chkDiariaSemanal: true,
            chkMensual: false,
            frecuencia: programacion.frecuencia === 'semanal' ? 'semanal' : 'diaria',
            diaEjecucion: programacion.dia_semana || '',
            horaH: hora12,
            horaM: redondearMinuto(parseInt(minutoStr, 10)),
            horaAmPm: ampm,
            rangoMensual: valoresPorDefectoRango(),
            // Editar una programación existente no implica querer un reporte
            // inmediato.
            chkGenerarAhora: false,
            rangoAhora: valoresPorDefectoRango(),
        });

        const idsGuardados = new Set((programacion.proveedores || []).map(String));
        setSeleccion(idsGuardados);
    }

    // Al abrir: consulta si hay una programación activa para este nivel (el
    // backend de reportes/programar-*/ responde 200 con `null` si no hay
    // ninguna, no 404 — ver programar_reporte_svc.obtener_programacion_activa).
    useEffect(() => {
        if (!abierto) return;
        let cancelado = false;
        setVista('cargando');
        reiniciarFormulario();

        (async () => {
            let programacion = null;
            try {
                // El backend ya lee num_usuario de la sesión Django
                // (request.session['num']), no del query string: ver
                // programar_reporte.py / obtener_programacion_activa.
                programacion = await obtener(endpointProgramar);
            } catch (error) {
                console.error('Error al consultar la programación activa:', error);
            }
            if (cancelado) return;
            setProgramacionActual(programacion || null);
            setVista(programacion ? 'resumen' : 'formulario');
        })();

        return () => { cancelado = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [abierto]);

    const nombresProveedoresResumen = useMemo(() => {
        if (!programacionActual) return [];
        return (programacionActual.proveedores || [])
            .map((id) => {
                const proveedor = proveedores.find((p) => String(obtenerNumeroProveedor(p)) === String(id));
                return proveedor ? obtenerNombreProveedor(proveedor) : null;
            })
            .filter(Boolean);
    }, [programacionActual, proveedores]);

    const todosMarcados = proveedores.length > 0
        && proveedores.every((p) => seleccion.has(String(obtenerNumeroProveedor(p))));

    function marcarTodosProveedores(marcado) {
        setSeleccion(marcado ? new Set(proveedores.map((p) => String(obtenerNumeroProveedor(p)))) : new Set());
    }

    function alCambiarProveedor(numero, marcado) {
        setSeleccion((prev) => {
            const siguiente = new Set(prev);
            if (marcado) siguiente.add(numero); else siguiente.delete(numero);
            return siguiente;
        });
    }

    // La generación inmediata es un extra de la programación diaria/semanal:
    // fuera de ese modo se desmarca para no arrastrar estado invisible.
    function alCambiarChkDiariaSemanal(marcado) {
        setForm((f) => ({
            ...f,
            chkDiariaSemanal: marcado,
            chkMensual: marcado ? false : f.chkMensual,
            chkGenerarAhora: marcado ? f.chkGenerarAhora : false,
        }));
    }

    function alCambiarChkMensual(marcado) {
        setForm((f) => ({
            ...f,
            chkMensual: marcado,
            chkDiariaSemanal: marcado ? false : f.chkDiariaSemanal,
            chkGenerarAhora: marcado ? false : f.chkGenerarAhora,
        }));
    }

    async function confirmarGeneracion() {
        if (!form.chkDiariaSemanal && !form.chkMensual) {
            mostrarToast('Selecciona un tipo de generación (Diaria o semanal / Mensual).', 'error');
            return;
        }

        if (seleccion.size === 0) {
            mostrarToast('Selecciona al menos un proveedor.', 'error');
            return;
        }

        if (!sesion?.num) {
            mostrarToast('No se pudo identificar tu sesión. Vuelve a iniciar sesión e intenta de nuevo.', 'error');
            return;
        }

        const proveedoresSeleccionados = [...seleccion].map(Number);

        if (form.chkMensual) {
            await generarReporteMensual(proveedoresSeleccionados);
        } else {
            await programarReporteRecurrente(proveedoresSeleccionados);
        }
    }

    async function generarReporteMensual(proveedoresSeleccionados) {
        const error = validarRangoMensual(form.rangoMensual);
        if (error) {
            mostrarToast(error, 'error');
            return;
        }

        const payload = {
            frecuencia: 'mensual',
            dia_desde: form.rangoMensual.desdeDia,
            mes_desde: form.rangoMensual.desdeMes,
            dia_hasta: form.rangoMensual.hastaDia,
            mes_hasta: form.rangoMensual.hastaMes,
            proveedores: proveedoresSeleccionados,
            // El backend lee num_usuario de la sesión Django (request.session
            // ['num']), igual que facturas — ya no se manda desde el cliente
            // (ver reportes/views/generar_reporte.py).
        };

        setGuardando(true);
        try {
            const resultado = await enviar(endpointGenerar, payload);
            mostrarToast(resultado?.mensaje || 'Reporte generado correctamente.', 'exito');
            onCerrar();
            onExito();
        } catch (error) {
            console.error('Error al generar el reporte:', error);
            mostrarToast('No se pudo generar el reporte: ' + error.message, 'error');
        } finally {
            setGuardando(false);
        }
    }

    async function programarReporteRecurrente(proveedoresSeleccionados) {
        const frecuencia = form.frecuencia === 'semanal' ? 'semanal' : 'diario';

        if (frecuencia === 'semanal' && !form.diaEjecucion) {
            mostrarToast('Selecciona el día de ejecución.', 'error');
            return;
        }

        // El rango de la generación inmediata se valida ANTES de guardar
        // nada: si está mal, no se quiere dejar la programación a medias.
        if (permitirGenerarAhora && form.chkGenerarAhora) {
            const errorRango = validarRangoMensual(form.rangoAhora);
            if (errorRango) {
                mostrarToast(errorRango, 'error');
                return;
            }
        }

        const payload = {
            frecuencia,
            dia_semana: frecuencia === 'semanal' ? form.diaEjecucion : null,
            hora: hora24Desde12(form),
            proveedores: proveedoresSeleccionados,
        };

        setGuardando(true);
        try {
            const resultado = await enviar(endpointProgramar, payload);
            mostrarToast(resultado?.mensaje || 'Programación guardada correctamente.', 'exito');

            // Extra opcional: una sola generación con el rango capturado, sobre
            // el endpoint de generación (este checkbox solo existe en el modal
            // personal). Va en su propio try para que un fallo aquí no se
            // reporte como si la programación no se hubiera guardado — la
            // programación NO se revierte.
            if (permitirGenerarAhora && form.chkGenerarAhora) {
                const payloadAhora = {
                    frecuencia: 'mensual',
                    dia_desde: form.rangoAhora.desdeDia,
                    mes_desde: form.rangoAhora.desdeMes,
                    dia_hasta: form.rangoAhora.hastaDia,
                    mes_hasta: form.rangoAhora.hastaMes,
                    proveedores: proveedoresSeleccionados,
                };

                try {
                    const resultadoAhora = await enviar(endpointGenerar, payloadAhora);
                    mostrarToast(resultadoAhora?.mensaje || 'Reporte generado con el rango seleccionado.', 'exito');
                    onExito();
                } catch (errorAhora) {
                    console.error('Error al generar el reporte inmediato:', errorAhora);
                    mostrarToast(
                        'La programación se guardó, pero no se pudo generar el reporte inmediato: ' + errorAhora.message,
                        'error',
                    );
                }
            }

            onCerrar();
        } catch (error) {
            console.error('Error al guardar la programación:', error);
            mostrarToast('No se pudo guardar la programación: ' + error.message, 'error');
        } finally {
            setGuardando(false);
        }
    }

    return (
        <Modal abierto={abierto} onCerrar={onCerrar} claseCard="invoxa-reportes-modal">
            <h2 className="invoxa-form-titulo">{titulo}</h2>
            <p className="invoxa-reportes-modal-subtitulo">{subtitulo}</p>

            {vista === 'cargando' && (
                <p className="invoxa-reportes-modal-subtitulo">Consultando programación actual…</p>
            )}

            {vista === 'resumen' && programacionActual && (
                <div className="invoxa-reportes-resumen">
                    <div className="invoxa-reportes-resumen-detalle">
                        <div className="invoxa-reportes-resumen-fila">
                            <span className="invoxa-reportes-resumen-etiqueta">
                                Frecuencia:{' '}
                                <strong className="invoxa-reportes-resumen-inline">
                                    {programacionActual.frecuencia === 'semanal' ? 'Semanal' : 'Diaria'}
                                </strong>
                            </span>
                            <span className="invoxa-reportes-resumen-valor">
                                {programacionActual.frecuencia === 'semanal'
                                    ? `Se genera un reporte cada ${capitalizar(programacionActual.dia_semana)}`
                                    : 'Se genera un reporte nuevo todos los días'}
                            </span>
                        </div>
                        <div className="invoxa-reportes-resumen-fila">
                            <span className="invoxa-reportes-resumen-etiqueta">Hora de generación</span>
                            <span className="invoxa-reportes-resumen-valor">{formatearHora12(programacionActual.hora)}</span>
                        </div>
                        <div className="invoxa-reportes-resumen-fila">
                            <span className="invoxa-reportes-resumen-etiqueta">Proveedores incluidos</span>
                            <ul className="invoxa-reportes-resumen-lista">
                                {nombresProveedoresResumen.length > 0
                                    ? nombresProveedoresResumen.map((nombre) => <li key={nombre}>{nombre}</li>)
                                    : <li>{(programacionActual.proveedores || []).length} proveedor(es)</li>}
                            </ul>
                        </div>
                    </div>
                    <div className="invoxa-form-acciones">
                        <button
                            type="button"
                            className="invoxa-btn invoxa-btn-primary"
                            onClick={() => { precargarDesdeProgramacion(programacionActual); setVista('formulario'); }}
                        >
                            Editar
                        </button>
                    </div>
                </div>
            )}

            {vista === 'formulario' && (
                <div>
                    <div className="invoxa-campo">
                        <span>Tipo de generación</span>
                        <div className="invoxa-filtro-checks">
                            <label className="invoxa-filtro-check">
                                <input
                                    type="checkbox"
                                    checked={form.chkDiariaSemanal}
                                    onChange={(e) => alCambiarChkDiariaSemanal(e.target.checked)}
                                />
                                <span>Diaria o semanal</span>
                            </label>
                            <label className="invoxa-filtro-check">
                                <input
                                    type="checkbox"
                                    checked={form.chkMensual}
                                    onChange={(e) => alCambiarChkMensual(e.target.checked)}
                                />
                                <span>Mensual</span>
                            </label>
                        </div>
                    </div>

                    {form.chkDiariaSemanal && (
                        <div className="invoxa-form-grid">
                            <label className="invoxa-campo">
                                <span>Frecuencia</span>
                                <select
                                    className="invoxa-input"
                                    value={form.frecuencia}
                                    onChange={(e) => actualizarForm({ frecuencia: e.target.value })}
                                >
                                    <option value="diaria">Diaria</option>
                                    <option value="semanal">Semanal</option>
                                </select>
                            </label>
                            <label className="invoxa-campo">
                                <span>Hora de generación</span>
                                <div className="invoxa-reportes-hora">
                                    <select
                                        className="invoxa-input"
                                        value={form.horaH}
                                        onChange={(e) => actualizarForm({ horaH: Number(e.target.value) })}
                                    >
                                        {opcionesHora12().map((h) => (
                                            <option key={h} value={h}>{String(h).padStart(2, '0')}</option>
                                        ))}
                                    </select>
                                    <select
                                        className="invoxa-input"
                                        value={form.horaM}
                                        onChange={(e) => actualizarForm({ horaM: Number(e.target.value) })}
                                    >
                                        {opcionesMinuto().map((m) => (
                                            <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
                                        ))}
                                    </select>
                                    <select
                                        className="invoxa-input"
                                        value={form.horaAmPm}
                                        onChange={(e) => actualizarForm({ horaAmPm: e.target.value })}
                                    >
                                        <option value="AM">AM</option>
                                        <option value="PM">PM</option>
                                    </select>
                                </div>
                            </label>
                        </div>
                    )}

                    {form.chkDiariaSemanal && form.frecuencia === 'semanal' && (
                        <div className="invoxa-form-grid">
                            <label className="invoxa-campo">
                                <span>Día de ejecución</span>
                                <select
                                    className="invoxa-input"
                                    value={form.diaEjecucion}
                                    onChange={(e) => actualizarForm({ diaEjecucion: e.target.value })}
                                >
                                    <option value="" disabled>Selecciona un día</option>
                                    {DIAS_SEMANA.map((dia) => (
                                        <option key={dia} value={dia.toLowerCase()}>{dia}</option>
                                    ))}
                                </select>
                            </label>
                        </div>
                    )}

                    {/* Extra opcional de la programación diaria/semanal, solo en
                        el modal personal: además de guardarla, dispara una
                        generación inmediata con el rango de abajo. */}
                    {permitirGenerarAhora && form.chkDiariaSemanal && (
                        <div className="invoxa-filtro-checks">
                            <label className="invoxa-filtro-check">
                                <input
                                    type="checkbox"
                                    checked={form.chkGenerarAhora}
                                    onChange={(e) => actualizarForm({ chkGenerarAhora: e.target.checked })}
                                />
                                <span>Generar también un reporte ahora</span>
                            </label>
                        </div>
                    )}

                    {permitirGenerarAhora && form.chkDiariaSemanal && form.chkGenerarAhora && (
                        <div className="invoxa-form-grid">
                            <label className="invoxa-campo">
                                <span>Desde (día / mes)</span>
                                <div className="invoxa-reportes-fecha-corta">
                                    <select
                                        className="invoxa-input"
                                        value={form.rangoAhora.desdeDia}
                                        onChange={(e) => actualizarForm({ rangoAhora: { ...form.rangoAhora, desdeDia: Number(e.target.value) } })}
                                    >
                                        {opcionesDia().map((d) => <option key={d} value={d}>{d}</option>)}
                                    </select>
                                    <select
                                        className="invoxa-input"
                                        value={form.rangoAhora.desdeMes}
                                        onChange={(e) => actualizarForm({ rangoAhora: { ...form.rangoAhora, desdeMes: Number(e.target.value) } })}
                                    >
                                        {opcionesMes().map(({ valor, nombre }) => <option key={valor} value={valor}>{nombre}</option>)}
                                    </select>
                                </div>
                            </label>
                            <label className="invoxa-campo">
                                <span>Hasta (día / mes)</span>
                                <div className="invoxa-reportes-fecha-corta">
                                    <select
                                        className="invoxa-input"
                                        value={form.rangoAhora.hastaDia}
                                        onChange={(e) => actualizarForm({ rangoAhora: { ...form.rangoAhora, hastaDia: Number(e.target.value) } })}
                                    >
                                        {opcionesDia().map((d) => <option key={d} value={d}>{d}</option>)}
                                    </select>
                                    <select
                                        className="invoxa-input"
                                        value={form.rangoAhora.hastaMes}
                                        onChange={(e) => actualizarForm({ rangoAhora: { ...form.rangoAhora, hastaMes: Number(e.target.value) } })}
                                    >
                                        {opcionesMes().map(({ valor, nombre }) => <option key={valor} value={valor}>{nombre}</option>)}
                                    </select>
                                </div>
                            </label>
                        </div>
                    )}

                    {form.chkMensual && (
                        <div className="invoxa-form-grid">
                            <label className="invoxa-campo">
                                <span>Desde (día / mes)</span>
                                <div className="invoxa-reportes-fecha-corta">
                                    <select
                                        className="invoxa-input"
                                        value={form.rangoMensual.desdeDia}
                                        onChange={(e) => actualizarForm({ rangoMensual: { ...form.rangoMensual, desdeDia: Number(e.target.value) } })}
                                    >
                                        {opcionesDia().map((d) => <option key={d} value={d}>{d}</option>)}
                                    </select>
                                    <select
                                        className="invoxa-input"
                                        value={form.rangoMensual.desdeMes}
                                        onChange={(e) => actualizarForm({ rangoMensual: { ...form.rangoMensual, desdeMes: Number(e.target.value) } })}
                                    >
                                        {opcionesMes().map(({ valor, nombre }) => <option key={valor} value={valor}>{nombre}</option>)}
                                    </select>
                                </div>
                            </label>
                            <label className="invoxa-campo">
                                <span>Hasta (día / mes)</span>
                                <div className="invoxa-reportes-fecha-corta">
                                    <select
                                        className="invoxa-input"
                                        value={form.rangoMensual.hastaDia}
                                        onChange={(e) => actualizarForm({ rangoMensual: { ...form.rangoMensual, hastaDia: Number(e.target.value) } })}
                                    >
                                        {opcionesDia().map((d) => <option key={d} value={d}>{d}</option>)}
                                    </select>
                                    <select
                                        className="invoxa-input"
                                        value={form.rangoMensual.hastaMes}
                                        onChange={(e) => actualizarForm({ rangoMensual: { ...form.rangoMensual, hastaMes: Number(e.target.value) } })}
                                    >
                                        {opcionesMes().map(({ valor, nombre }) => <option key={valor} value={valor}>{nombre}</option>)}
                                    </select>
                                </div>
                            </label>
                        </div>
                    )}

                    <div className="invoxa-campo invoxa-reportes-proveedores-campo">
                        <span>Proveedores</span>
                        <div className="invoxa-reportes-proveedores-box">
                            <label className="invoxa-reportes-proveedor-check invoxa-reportes-proveedor-check--master">
                                <input
                                    type="checkbox"
                                    checked={todosMarcados}
                                    onChange={(e) => marcarTodosProveedores(e.target.checked)}
                                />
                                Todos los proveedores
                            </label>
                            <div className="invoxa-reportes-proveedores-lista">
                                {proveedores.map((p) => {
                                    const numero = String(obtenerNumeroProveedor(p));
                                    return (
                                        <label className="invoxa-reportes-proveedor-check" key={numero}>
                                            <input
                                                type="checkbox"
                                                value={numero}
                                                checked={seleccion.has(numero)}
                                                onChange={(e) => alCambiarProveedor(numero, e.target.checked)}
                                            />
                                            {obtenerNombreProveedor(p)}
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <div className="invoxa-form-acciones">
                        <button type="button" className="invoxa-btn invoxa-btn-secondary" onClick={onCerrar}>
                            Cancelar
                        </button>
                        <button
                            type="button"
                            className="invoxa-btn invoxa-btn-primary"
                            disabled={guardando}
                            onClick={confirmarGeneracion}
                        >
                            {guardando ? 'Guardando…' : (nivel === 'sistema' ? 'Guardar' : 'Generar')}
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    );
}
