// Portado de la sección "Modal: subir comprobante de pago (asistente de 2
// pasos)" de OldFrontEnd/Components/facturas/Methods/facturas.js — la pieza
// más delicada del módulo. Conserva:
//   - Paso 1: archivo del comprobante. Paso 2: fecha/monto/cuenta + checklist
//     de facturas "Autorizada" del mismo proveedor.
//   - El monto debe cuadrar EXACTO con la suma de las facturas marcadas; si
//     no cuadra, se pregunta una vez (mostrarConfirmacion) y, si se confirma,
//     exige justificación antes de dejar aplicar el pago.
//   - Una sola llamada final: PATCH /facturas/pago/ multipart/form-data.
//
// La pregunta por la diferencia solo se dispara cuando el campo "Monto
// pagado" NO está enfocado (blur, o cambios en otros campos/checkboxes) —
// mismo criterio que el original, para no interrumpir mientras se teclea.
import { useEffect, useRef, useState } from 'react';
import { parchar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import { mostrarConfirmacion } from '../../componentes/Confirmacion.jsx';
import { formatearFechaTabla } from '../../servicios/fechas.js';
import { solicitarRefrescoNotificaciones } from '../../contextos/RefrescoContexto.js';
import Modal from '../../componentes/Modal.jsx';
import Dropzone from './Dropzone.jsx';
import { iconoCargarArchivo } from '@/assets/iconos/facturas/index.js';
import { obtenerCodigo, obtenerEstado, obtenerFechaEmision, obtenerNombreProveedor, obtenerTotal, formatearMoneda } from './utilidadesFacturas.js';

export default function ModalComprobante({ abierto, facturaOrigen, proveedorNombre, facturasCompletas, onCerrar, onExito }) {
    const [paso, setPaso] = useState(1);
    const [archivo, setArchivo] = useState(null);
    const [fecha, setFecha] = useState('');
    const [monto, setMonto] = useState('');
    const [cuenta, setCuenta] = useState('');
    const [justificacion, setJustificacion] = useState('');
    const [seleccionadas, setSeleccionadas] = useState(new Set());
    const [diferenciaEstado, setDiferenciaEstado] = useState('sin_diferencia'); // sin_diferencia | pendiente | confirmada | rechazada
    const [diferenciaValor, setDiferenciaValor] = useState(null);
    const [enviando, setEnviando] = useState(false);

    const justificacionRef = useRef(null);
    const diferenciaEstadoRef = useRef('sin_diferencia');
    const diferenciaValorRef = useRef(null);

    useEffect(() => { diferenciaEstadoRef.current = diferenciaEstado; }, [diferenciaEstado]);
    useEffect(() => { diferenciaValorRef.current = diferenciaValor; }, [diferenciaValor]);

    // Reinicia el asistente cada vez que se abre para una factura distinta,
    // igual que abrirModalComprobante()/abrirPasoDosComprobante() en el original.
    useEffect(() => {
        if (!abierto) return;
        setPaso(1);
        setArchivo(null);
        setFecha('');
        setMonto('');
        setCuenta('');
        setJustificacion('');
        setSeleccionadas(facturaOrigen != null ? new Set([String(facturaOrigen)]) : new Set());
        setDiferenciaEstado('sin_diferencia');
        setDiferenciaValor(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [abierto, facturaOrigen]);

    // Checklist del paso 2: solo facturas "Autorizada" del mismo proveedor que
    // la factura que abrió el asistente.
    const pendientes = facturasCompletas.filter((f) => (
        obtenerEstado(f) === 'Autorizada' && obtenerNombreProveedor(f) === proveedorNombre
    ));

    const montoNumerico = parseFloat(monto) || 0;
    const totalSeleccionado = pendientes
        .filter((f) => seleccionadas.has(String(obtenerCodigo(f))))
        .reduce((suma, f) => suma + Number(obtenerTotal(f)), 0);
    const restante = Math.round((montoNumerico - totalSeleccionado) * 100) / 100;
    const mostrarBloqueJustificacion = diferenciaEstado === 'confirmada' && diferenciaValor === restante;

    const datosBase = seleccionadas.size > 0 && !!fecha && /^\d{18}$/.test(cuenta) && montoNumerico > 0;

    function manejarArchivoComprobante(archivos) {
        const candidato = archivos[0];
        const tiposValidos = ['image/', 'application/pdf'];
        const esValido = tiposValidos.some((tipo) => candidato.type.startsWith(tipo));

        if (!esValido) {
            mostrarToast('Solo se aceptan imágenes o archivos PDF.', 'error');
            return;
        }

        setArchivo(candidato);
        setPaso(2);
    }

    // Recalcula si hay que preguntar por la diferencia. `montoEnfocado` refleja
    // si el usuario sigue tecleando en "Monto pagado" (en ese caso no se
    // interrumpe); `restanteCalculado`/`seleccionSet` se pasan explícitos para
    // no depender de un `monto`/`seleccionadas` que React todavía no comprometió.
    function evaluarDiferencia({ montoTexto = monto, seleccionSet = seleccionadas, montoEnfocado }) {
        const montoNum = parseFloat(montoTexto) || 0;
        const seleccionado = pendientes
            .filter((f) => seleccionSet.has(String(obtenerCodigo(f))))
            .reduce((suma, f) => suma + Number(obtenerTotal(f)), 0);
        const restanteCalculado = Math.round((montoNum - seleccionado) * 100) / 100;

        if (restanteCalculado === 0) {
            setDiferenciaEstado('sin_diferencia');
            setDiferenciaValor(null);
            return;
        }

        if (montoNum > 0 && seleccionSet.size > 0 && !montoEnfocado) {
            const yaResuelta = diferenciaEstadoRef.current === 'confirmada' || diferenciaEstadoRef.current === 'rechazada';
            const debePreguntar = diferenciaEstadoRef.current === 'sin_diferencia'
                || (yaResuelta && diferenciaValorRef.current !== restanteCalculado);

            if (debePreguntar) {
                setDiferenciaValor(restanteCalculado);
                setDiferenciaEstado('pendiente');
                preguntarPorDiferencia(restanteCalculado);
            }
        }
    }

    // Pregunta por una diferencia recién detectada. Si el usuario ya cambió el
    // monto/facturas mientras se mostraba el diálogo (diferenciaEstado ya no
    // es 'pendiente' para este mismo valor), se descarta la respuesta.
    async function preguntarPorDiferencia(restanteEsperado) {
        const confirmado = await mostrarConfirmacion(
            '¿Está seguro del monto ingresado a pagar?',
            { titulo: 'Monto distinto al debido' },
        );
        if (diferenciaEstadoRef.current !== 'pendiente' || diferenciaValorRef.current !== restanteEsperado) return;

        setDiferenciaEstado(confirmado ? 'confirmada' : 'rechazada');
        if (confirmado) justificacionRef.current?.focus();
    }

    function alCambiarSeleccion(codigo, marcada) {
        const nuevo = new Set(seleccionadas);
        if (marcada) nuevo.add(codigo); else nuevo.delete(codigo);
        setSeleccionadas(nuevo);
        evaluarDiferencia({ seleccionSet: nuevo, montoEnfocado: false });
    }

    // Intercepta el click en "Aplicar pago": con el restante en $0 aplica
    // directo; si hay diferencia sin resolver, vuelve a preguntar en vez de no
    // hacer nada; si ya la confirmó pero dejó la justificación vacía, la pide.
    async function alAplicarPago() {
        if (restante !== 0) {
            const yaConfirmada = diferenciaEstado === 'confirmada' && diferenciaValor === restante;

            if (!yaConfirmada) {
                setDiferenciaValor(restante);
                setDiferenciaEstado('pendiente');
                preguntarPorDiferencia(restante);
                return;
            }

            if (justificacion.trim() === '') {
                mostrarToast('Agrega la justificación del monto antes de aplicar el pago.', 'error');
                justificacionRef.current?.focus();
                return;
            }
        }

        await enviarComprobante();
    }

    async function enviarComprobante() {
        const facturasMarcadas = pendientes
            .filter((f) => seleccionadas.has(String(obtenerCodigo(f))))
            .map((f) => Number(obtenerCodigo(f)));

        const formData = new FormData();
        formData.append('archivo', archivo);
        formData.append('fecha', fecha);
        formData.append('monto_pagado', monto);
        formData.append('cuenta', cuenta);
        formData.append('facturas', JSON.stringify(facturasMarcadas));
        // No se manda num_usuario: el backend lo toma siempre de la sesión
        // (H3, anti-IDOR) — ver facturas/views/update_facturas.py.

        // Solo viaja cuando el monto difiere y el usuario ya lo confirmó.
        if (diferenciaEstado === 'confirmada') {
            formData.append('justificacion', justificacion.trim());
        }

        setEnviando(true);
        try {
            await parchar(Endpoints.facturasPago, formData);

            mostrarToast('Pago aplicado correctamente.', 'exito');
            onCerrar();
            onExito();
            // El backend deja una notificación PAG: refresco inmediato de la
            // campana (ver RefrescoContexto.js).
            solicitarRefrescoNotificaciones();
        } catch (error) {
            console.error('Error al aplicar el pago:', error);
            mostrarToast('No se pudo aplicar el pago: ' + error.message, 'error');
        } finally {
            setEnviando(false);
        }
    }

    return (
        <Modal abierto={abierto} onCerrar={onCerrar} claseCard="invoxa-modal-card-comprobante">
            {paso === 1 ? (
                <div>
                    <button className="invoxa-modal-titulo-btn" type="button">Cargar comprobante de pago</button>

                    <Dropzone
                        icono={iconoCargarArchivo}
                        texto="Arrastra y sube tu comprobante"
                        accept="image/*,application/pdf"
                        onArchivos={manejarArchivoComprobante}
                    />
                </div>
            ) : (
                <div>
                    <h2 className="invoxa-form-titulo">Datos del pago — {proveedorNombre}</h2>

                    <div className="invoxa-form-grid">
                        <label className="invoxa-campo">
                            <span>Fecha de pago</span>
                            <input
                                type="date"
                                className="invoxa-input"
                                required
                                value={fecha}
                                onChange={(e) => { setFecha(e.target.value); evaluarDiferencia({ montoEnfocado: false }); }}
                            />
                        </label>

                        <label className="invoxa-campo">
                            <span>Monto pagado</span>
                            <input
                                type="number"
                                className="invoxa-input"
                                step="0.01"
                                min="0"
                                required
                                value={monto}
                                onChange={(e) => {
                                    setMonto(e.target.value);
                                    evaluarDiferencia({ montoTexto: e.target.value, montoEnfocado: true });
                                }}
                                onBlur={() => evaluarDiferencia({ montoEnfocado: false })}
                            />
                        </label>

                        <label className="invoxa-campo invoxa-campo-ancho">
                            <span>Cuenta bancaria (CLABE, 18 dígitos)</span>
                            <input
                                type="text"
                                className="invoxa-input"
                                maxLength={18}
                                pattern="\d{18}"
                                required
                                value={cuenta}
                                onChange={(e) => { setCuenta(e.target.value); evaluarDiferencia({ montoEnfocado: false }); }}
                            />
                        </label>
                    </div>

                    <div className="invoxa-comp-facturas">
                        <div className="invoxa-comp-facturas-header">
                            <span>Facturas pendientes</span>
                            <span className="invoxa-comp-facturas-sub">Pertenecientes a {proveedorNombre}</span>
                        </div>
                        <div className="invoxa-comp-facturas-lista">
                            {pendientes.map((f) => {
                                const codigo = String(obtenerCodigo(f));
                                return (
                                    <label className="invoxa-comp-factura-item" key={codigo}>
                                        <input
                                            type="checkbox"
                                            className="invoxa-comp-factura-check"
                                            checked={seleccionadas.has(codigo)}
                                            onChange={(e) => alCambiarSeleccion(codigo, e.target.checked)}
                                        />
                                        <span className="invoxa-comp-factura-info">
                                            <strong>{codigo}</strong>
                                            <span>Fecha emisión: {formatearFechaTabla(obtenerFechaEmision(f))}</span>
                                        </span>
                                        <span className="invoxa-comp-factura-monto">{formatearMoneda(obtenerTotal(f))}</span>
                                    </label>
                                );
                            })}
                        </div>
                    </div>

                    <div className="invoxa-comp-resumen">
                        <div className="invoxa-comp-resumen-linea">
                            <span>Total del comprobante</span>
                            <strong>{formatearMoneda(montoNumerico)}</strong>
                        </div>
                        <div className="invoxa-comp-resumen-linea">
                            <span>Facturas seleccionadas</span>
                            <strong>-{formatearMoneda(totalSeleccionado)}</strong>
                        </div>
                        <div className="invoxa-comp-resumen-linea invoxa-comp-resumen-restante">
                            <span>Restante por asignar</span>
                            <strong>{formatearMoneda(restante)}</strong>
                        </div>
                    </div>

                    {/* Solo se muestra cuando el usuario confirma que quiere pagar un
                        monto distinto a la suma de las facturas seleccionadas. */}
                    {mostrarBloqueJustificacion && (
                        <div className="invoxa-comp-alerta-diferencia">
                            <p className="invoxa-comp-alerta-texto">
                                El monto no coincide con la suma de las facturas seleccionadas. Explica por qué se paga este monto.
                            </p>
                            <label className="invoxa-campo invoxa-campo-ancho">
                                <span>Justificación (obligatoria)</span>
                                <textarea
                                    ref={justificacionRef}
                                    className="invoxa-input"
                                    rows={3}
                                    maxLength={500}
                                    required
                                    value={justificacion}
                                    onChange={(e) => setJustificacion(e.target.value)}
                                />
                            </label>
                        </div>
                    )}

                    <div className="invoxa-form-acciones">
                        <button type="button" className="invoxa-btn invoxa-btn-secondary" onClick={onCerrar}>
                            Cancelar
                        </button>
                        <button
                            type="button"
                            className="invoxa-btn invoxa-btn-agregar"
                            disabled={!datosBase || enviando}
                            onClick={alAplicarPago}
                        >
                            {enviando ? 'Aplicando…' : 'Aplicar pago'}
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    );
}
