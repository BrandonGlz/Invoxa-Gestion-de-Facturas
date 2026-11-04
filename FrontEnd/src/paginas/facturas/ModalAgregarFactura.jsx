// Portado de la sección "agregar factura campo por campo" de
// OldFrontEnd/Components/facturas/Methods/facturas.js. Conserva la lógica de
// sp_insertar_factura (ver database/sp.sql): con varios conceptos se manda
// cantidad=1 y precio_unitario = suma de (cantidad*precioUnitario) de todos
// los renglones, para que el total del encabezado cuadre con la suma real
// de las líneas insertadas después en FACTURA_CONCEPTO.
import { useEffect, useMemo, useState } from 'react';
import { enviar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import Modal from '../../componentes/Modal.jsx';

let contadorFila = 0;
function filaVacia() {
    contadorFila += 1;
    return { id: contadorFila, descripcion: '', cantidad: '', precio: '' };
}

export default function ModalAgregarFactura({ abierto, onCerrar, proveedores, onExito }) {
    const [numProveedor, setNumProveedor] = useState('');
    const [fechaEmision, setFechaEmision] = useState('');
    const [limitePago, setLimitePago] = useState('');
    const [tasaIva, setTasaIva] = useState('0.16');
    const [conceptos, setConceptos] = useState([filaVacia()]);
    const [guardando, setGuardando] = useState(false);

    // Reinicia el formulario cada vez que se abre, igual que
    // abrirModalAgregarForm() en el original.
    useEffect(() => {
        if (!abierto) return;
        setNumProveedor('');
        setFechaEmision('');
        setLimitePago('');
        setTasaIva('0.16');
        setConceptos([filaVacia()]);
    }, [abierto]);

    const { subTotal, iva, total } = useMemo(() => {
        const tasa = parseFloat(tasaIva) || 0;
        const sub = conceptos.reduce((suma, fila) => {
            const cantidad = parseFloat(fila.cantidad) || 0;
            const precio = parseFloat(fila.precio) || 0;
            return suma + cantidad * precio;
        }, 0);
        return { subTotal: sub, iva: sub * tasa, total: sub + sub * tasa };
    }, [conceptos, tasaIva]);

    function actualizarConcepto(id, campo, valor) {
        setConceptos((lista) => lista.map((c) => (c.id === id ? { ...c, [campo]: valor } : c)));
    }

    function agregarConcepto() {
        setConceptos((lista) => [...lista, filaVacia()]);
    }

    // Siempre debe quedar al menos un renglón: el botón de quitar de la
    // última fila viene deshabilitado (ver el `disabled` en el render).
    function quitarConcepto(id) {
        setConceptos((lista) => (lista.length <= 1 ? lista : lista.filter((c) => c.id !== id)));
    }

    async function guardarFactura(e) {
        e.preventDefault();

        const numProveedorInt = parseInt(numProveedor, 10);
        if (!numProveedorInt) {
            mostrarToast('Selecciona un proveedor.', 'error');
            return;
        }

        const renglones = conceptos.map((fila) => ({
            descripcion: fila.descripcion.trim(),
            cantidad: parseInt(fila.cantidad, 10),
            precioUnitario: parseFloat(fila.precio),
        }));

        const subTotalRedondeado = Math.round(
            renglones.reduce((suma, r) => suma + r.cantidad * r.precioUnitario, 0) * 100,
        ) / 100;

        const datosFactura = {
            fecha_emision: fechaEmision,
            precio_unitario: subTotalRedondeado,
            cantidad: 1,
            tasa_iva: parseFloat(tasaIva),
            limite_pago: limitePago,
            estado: 'REC', // toda factura nueva entra como "Recibida"
            proveedor: numProveedorInt,
            comprobante: null, // se asigna después, cuando se suba el comprobante de pago
            // No se manda num_usuario: el backend lo toma siempre de la sesión
            // (H3, ver facturas/views/sp_facturas.py).
        };

        setGuardando(true);
        try {
            const resultado = await enviar(Endpoints.facturasInsert, datosFactura);

            // Un concepto + su asociación por cada renglón capturado en el formulario.
            for (const renglon of renglones) {
                const concepto = await enviar(Endpoints.facturasConceptos, { descripcion: renglon.descripcion });
                await enviar(Endpoints.facturasConceptoAsociar, {
                    factura: resultado.num,
                    concepto: concepto.num,
                    cantidad: renglon.cantidad,
                    precio_unitario: renglon.precioUnitario,
                });
            }

            onCerrar();
            onExito();
        } catch (error) {
            console.error('Error al crear factura:', error);
            mostrarToast('No se pudo crear la factura: ' + error.message, 'error');
        } finally {
            setGuardando(false);
        }
    }

    return (
        <Modal abierto={abierto} onCerrar={onCerrar} claseCard="invoxa-modal-card-form">
            <h2 className="invoxa-form-titulo">Agregar factura</h2>

            <form className="invoxa-form-factura" onSubmit={guardarFactura}>
                <div className="invoxa-form-grid">
                    <label className="invoxa-campo">
                        <span>Fecha de emisión</span>
                        <input
                            type="date"
                            className="invoxa-input"
                            required
                            value={fechaEmision}
                            onChange={(e) => setFechaEmision(e.target.value)}
                        />
                    </label>

                    <label className="invoxa-campo">
                        <span>Límite de pago</span>
                        <input
                            type="date"
                            className="invoxa-input"
                            required
                            value={limitePago}
                            onChange={(e) => setLimitePago(e.target.value)}
                        />
                    </label>

                    <label className="invoxa-campo">
                        <span>Tasa de IVA</span>
                        <select
                            className="invoxa-input"
                            required
                            value={tasaIva}
                            onChange={(e) => setTasaIva(e.target.value)}
                        >
                            <option value="0.16">16%</option>
                            <option value="0.08">8%</option>
                            <option value="0">0% (exento)</option>
                        </select>
                    </label>

                    <label className="invoxa-campo">
                        <span>Proveedor</span>
                        <select
                            className="invoxa-input"
                            required
                            value={numProveedor}
                            onChange={(e) => setNumProveedor(e.target.value)}
                        >
                            <option value="" disabled>Selecciona un proveedor</option>
                            {proveedores.map((p) => (
                                <option key={p.numero_proveedor} value={p.numero_proveedor}>
                                    {p.nombre_proveedor}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>

                <div className="invoxa-form-conceptos">
                    <div className="invoxa-form-conceptos-header">
                        <span className="invoxa-form-conceptos-titulo">Conceptos</span>
                        <button
                            type="button"
                            className="invoxa-btn invoxa-btn-secondary invoxa-btn-agregar-concepto"
                            onClick={agregarConcepto}
                        >
                            + Agregar concepto
                        </button>
                    </div>

                    <div className="invoxa-form-conceptos-filas">
                        {conceptos.map((fila) => (
                            <div className="invoxa-concepto-fila" key={fila.id}>
                                <label className="invoxa-campo invoxa-concepto-descripcion">
                                    <span>Descripción</span>
                                    <input
                                        type="text"
                                        className="invoxa-input"
                                        maxLength={50}
                                        required
                                        value={fila.descripcion}
                                        onChange={(e) => actualizarConcepto(fila.id, 'descripcion', e.target.value)}
                                    />
                                </label>

                                <label className="invoxa-campo invoxa-concepto-cantidad">
                                    <span>Cantidad</span>
                                    <input
                                        type="number"
                                        className="invoxa-input"
                                        step="1"
                                        min="1"
                                        required
                                        value={fila.cantidad}
                                        onChange={(e) => actualizarConcepto(fila.id, 'cantidad', e.target.value)}
                                    />
                                </label>

                                <label className="invoxa-campo invoxa-concepto-precio">
                                    <span>Precio unitario</span>
                                    <input
                                        type="number"
                                        className="invoxa-input"
                                        step="0.01"
                                        min="0"
                                        required
                                        value={fila.precio}
                                        onChange={(e) => actualizarConcepto(fila.id, 'precio', e.target.value)}
                                    />
                                </label>

                                <button
                                    type="button"
                                    className="invoxa-concepto-quitar"
                                    aria-label="Quitar concepto"
                                    disabled={conceptos.length <= 1}
                                    onClick={() => quitarConcepto(fila.id)}
                                >
                                    &times;
                                </button>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="invoxa-form-calculados">
                    <div className="invoxa-form-calculado-item">
                        <span>Sub total</span>
                        <strong>${subTotal.toFixed(2)}</strong>
                    </div>
                    <div className="invoxa-form-calculado-item">
                        <span>IVA</span>
                        <strong>${iva.toFixed(2)}</strong>
                    </div>
                    <div className="invoxa-form-calculado-item invoxa-form-calculado-total">
                        <span>Total</span>
                        <strong>${total.toFixed(2)}</strong>
                    </div>
                </div>

                <div className="invoxa-form-acciones">
                    <button type="button" className="invoxa-btn invoxa-btn-secondary" onClick={onCerrar}>
                        Cancelar
                    </button>
                    <button type="submit" className="invoxa-btn invoxa-btn-agregar" disabled={guardando}>
                        {guardando ? 'Guardando…' : 'Guardar factura'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
