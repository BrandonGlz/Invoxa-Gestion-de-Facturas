// Portado de OldFrontEnd/Components/configuracion/{configuracion.html,Methods/configuracion.js}.
// Reutiliza el layout de Perfil.css (misma estructura .invoxa-perfil/.perfil-tarjeta/
// .perfil-card) más las diferencias propias en Configuracion.css. Conserva:
// solo-ADM (la ruta ya lo protege en App.jsx), PATCH parcial (solo los campos
// que cambiaron respecto a lo cargado), y el resolver automático de
// dia_corte/max_antiguedad_dias.
//
// Adaptación deliberada respecto al original: el frontend viejo trataba un
// campo numérico vaciado como "sin cambios" (nunca mandaba NULL) — un campo
// vacío simplemente se omitía del PATCH. Eso hacía imposible volver
// dia_corte/max_antiguedad_dias a modo automático/sin-límite desde la UI, algo
// que el backend sí soporta (PATCH con la clave presente y valor NULL). Aquí,
// para esos dos campos, vaciar el input y guardar manda NULL explícito; el
// resto de campos (incluyendo plazo_pago, que no es nulificable) conserva el
// comportamiento original de "vacío = sin cambios".
import { useEffect, useState } from 'react';
import { obtener, parchar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import { imagenFotoFiscal } from '@/assets/imagenes/index.js';
import '../perfil/Perfil.css';
import './Configuracion.css';

function comoTexto(valor) {
    return valor === null || valor === undefined ? '' : String(valor);
}

// Campo de texto: vacío o distinto de lo guardado, si no cambió no se manda.
function textoCambiado(texto, valorGuardado) {
    const limpio = texto.trim();
    if (limpio === comoTexto(valorGuardado).trim()) return undefined;
    return limpio;
}

// Campo entero NO nulificable (plazo de pago): vacío = sin cambios, igual que
// el original. Lanza Error si el texto no es un entero válido.
function enteroCambiadoRequerido(texto, valorGuardado, etiqueta) {
    const limpio = texto.trim();
    if (limpio === '') return undefined;
    const numero = Number(limpio);
    if (!Number.isInteger(numero)) {
        throw new Error(`El campo "${etiqueta}" debe ser un número entero.`);
    }
    if (numero === Number(valorGuardado)) return undefined;
    return numero;
}

// Campo entero NULIFICABLE (dia_corte, max_antiguedad_dias): vaciarlo manda
// NULL explícito (vuelve a automático/sin límite). Lanza Error si el texto no
// es un entero válido.
function enteroCambiadoNulificable(texto, valorGuardado, etiqueta) {
    const limpio = texto.trim();
    const guardadoTexto = comoTexto(valorGuardado);
    if (limpio === guardadoTexto) return undefined;
    if (limpio === '') return null;
    const numero = Number(limpio);
    if (!Number.isInteger(numero)) {
        throw new Error(`El campo "${etiqueta}" debe ser un número entero.`);
    }
    return numero;
}

function soloCambios(candidatos) {
    const cambios = {};
    Object.entries(candidatos).forEach(([clave, valor]) => {
        if (valor !== undefined) cambios[clave] = valor;
    });
    return cambios;
}

export default function Configuracion() {
    const [configuracion, setConfiguracion] = useState(null);
    const [cargando, setCargando] = useState(true);

    const [razonSocial, setRazonSocial] = useState('');
    const [rfc, setRfc] = useState('');
    const [celular, setCelular] = useState('');
    const [correo, setCorreo] = useState('');
    const [moneda, setMoneda] = useState('');
    const [guardandoFiscal, setGuardandoFiscal] = useState(false);

    const [plazo, setPlazo] = useState('');
    const [diaCorte, setDiaCorte] = useState('');
    const [antiguedad, setAntiguedad] = useState('');
    const [guardandoTiempos, setGuardandoTiempos] = useState(false);

    function pintarFormularios(config) {
        setRazonSocial(comoTexto(config.razon_social));
        setRfc(comoTexto(config.rfc));
        setCelular(comoTexto(config.celular));
        setCorreo(comoTexto(config.correo));
        setMoneda(comoTexto(config.moneda));
        setPlazo(comoTexto(config.plazo_pago_dias));
        setDiaCorte(comoTexto(config.dia_corte));
        setAntiguedad(comoTexto(config.max_antiguedad_dias));
    }

    useEffect(() => {
        let cancelado = false;

        async function cargar() {
            try {
                const datos = await obtener(Endpoints.configuracion);
                if (cancelado) return;
                setConfiguracion(datos);
                pintarFormularios(datos);
            } catch (error) {
                console.error('Error al cargar la configuración del sistema:', error);
                mostrarToast(`No se pudo cargar la configuración del sistema: ${error.message}`, 'error');
            } finally {
                if (!cancelado) setCargando(false);
            }
        }

        cargar();
        return () => { cancelado = true; };
    }, []);

    async function guardarCambios(cambios) {
        const nuevaConfiguracion = await parchar(Endpoints.configuracion, cambios);
        setConfiguracion(nuevaConfiguracion);
        pintarFormularios(nuevaConfiguracion);
        return nuevaConfiguracion;
    }

    async function alGuardarFiscal(e) {
        e.preventDefault();
        if (!configuracion) {
            mostrarToast('Todavía no se cargó la configuración del sistema.', 'error');
            return;
        }

        const cambios = soloCambios({
            razon_social: textoCambiado(razonSocial, configuracion.razon_social),
            rfc: textoCambiado(rfc, configuracion.rfc),
            celular: textoCambiado(celular, configuracion.celular),
            correo: textoCambiado(correo, configuracion.correo),
            moneda: textoCambiado(moneda, configuracion.moneda),
        });

        if (Object.keys(cambios).length === 0) {
            mostrarToast('No hay cambios que guardar en el perfil fiscal.', 'info');
            return;
        }

        setGuardandoFiscal(true);
        try {
            await guardarCambios(cambios);
            mostrarToast('Perfil fiscal actualizado correctamente.', 'exito');
        } catch (error) {
            console.error('Error al actualizar el perfil fiscal:', error);
            mostrarToast(`No se pudo actualizar el perfil fiscal: ${error.message}`, 'error');
        } finally {
            setGuardandoFiscal(false);
        }
    }

    async function alGuardarTiempos(e) {
        e.preventDefault();
        if (!configuracion) {
            mostrarToast('Todavía no se cargó la configuración del sistema.', 'error');
            return;
        }

        let cambios;
        try {
            cambios = soloCambios({
                plazo_pago_dias: enteroCambiadoRequerido(plazo, configuracion.plazo_pago_dias, 'Plazo de pago'),
                dia_corte: enteroCambiadoNulificable(diaCorte, configuracion.dia_corte, 'Día de corte'),
                max_antiguedad_dias: enteroCambiadoNulificable(antiguedad, configuracion.max_antiguedad_dias, 'Máxima antigüedad'),
            });
        } catch (error) {
            mostrarToast(error.message, 'error');
            return;
        }

        if (Object.keys(cambios).length === 0) {
            mostrarToast('No hay cambios que guardar en los tiempos de pago.', 'info');
            return;
        }

        setGuardandoTiempos(true);
        try {
            await guardarCambios(cambios);
            mostrarToast('Tiempos de pago actualizados correctamente.', 'exito');
        } catch (error) {
            console.error('Error al actualizar los tiempos de pago:', error);
            mostrarToast(`No se pudieron actualizar los tiempos de pago: ${error.message}`, 'error');
        } finally {
            setGuardandoTiempos(false);
        }
    }

    return (
        <div className="invoxa-perfil">
            <aside className="perfil-tarjeta">
                <button className="perfil-volver" type="button" aria-label="Volver">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="19" y1="12" x2="5" y2="12"></line>
                        <polyline points="12 19 5 12 12 5"></polyline>
                    </svg>
                </button>

                <div className="perfil-avatar config-avatar">
                    <img src={imagenFotoFiscal} alt="Perfil fiscal" />
                </div>

                <h2 className="perfil-nombre">{razonSocial || 'Razón social'}</h2>
                <p className="perfil-rol">{rfc}</p>

                <p className="perfil-miembro">Fundada desde enero 2026</p>
            </aside>

            <section className="perfil-detalle">
                <div className="perfil-card">
                    <h3 className="perfil-card-titulo">
                        Perfil fiscal
                        <span className="perfil-card-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3 21h18"></path>
                                <path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16"></path>
                                <path d="M15 21V9h2a2 2 0 0 1 2 2v10"></path>
                                <line x1="9" y1="7" x2="11" y2="7"></line>
                                <line x1="9" y1="11" x2="11" y2="11"></line>
                                <line x1="9" y1="15" x2="11" y2="15"></line>
                            </svg>
                        </span>
                    </h3>

                    <form className="perfil-card-body" onSubmit={alGuardarFiscal}>
                        <div className="perfil-grid-3">
                            <div className="perfil-campo">
                                <label htmlFor="config-razon-social">Razón social</label>
                                <input
                                    type="text"
                                    id="config-razon-social"
                                    placeholder="Empresa S.A"
                                    value={razonSocial}
                                    onChange={(e) => setRazonSocial(e.target.value)}
                                    disabled={cargando}
                                />
                            </div>
                            <div className="perfil-campo">
                                <label htmlFor="config-rfc">RFC</label>
                                <input
                                    type="text"
                                    id="config-rfc"
                                    placeholder="EME8763H21"
                                    value={rfc}
                                    onChange={(e) => setRfc(e.target.value)}
                                    disabled={cargando}
                                />
                            </div>
                            <div className="perfil-campo">
                                <label htmlFor="config-celular">Celular directo</label>
                                <input
                                    type="tel"
                                    id="config-celular"
                                    placeholder="664-123-1234"
                                    value={celular}
                                    onChange={(e) => setCelular(e.target.value)}
                                    disabled={cargando}
                                />
                            </div>
                        </div>

                        <div className="config-fila-doble">
                            <div className="perfil-campo config-campo-correo">
                                <label htmlFor="config-correo">Correo electrónico</label>
                                <input
                                    type="email"
                                    id="config-correo"
                                    placeholder="correo@contacto.com"
                                    value={correo}
                                    onChange={(e) => setCorreo(e.target.value)}
                                    disabled={cargando}
                                />
                            </div>
                            <div className="perfil-campo config-campo-moneda">
                                <label htmlFor="config-moneda">Moneda principal</label>
                                <select
                                    id="config-moneda"
                                    className="config-select"
                                    value={moneda}
                                    onChange={(e) => setMoneda(e.target.value)}
                                    disabled={cargando}
                                >
                                    <option value="" disabled>MXN-Peso Mexicano</option>
                                    <option value="MXN">MXN - Peso Mexicano</option>
                                    <option value="USD">USD - Dólar estadounidense</option>
                                    <option value="EUR">EUR - Euro</option>
                                </select>
                            </div>
                            <button className="perfil-btn-editar" type="submit" disabled={cargando || guardandoFiscal}>
                                {guardandoFiscal ? 'Guardando…' : 'Editar'}
                            </button>
                        </div>
                    </form>
                </div>

                <div className="perfil-card">
                    <h3 className="perfil-card-titulo">
                        Tiempos de pago
                        <span className="perfil-card-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="13" r="8"></circle>
                                <line x1="12" y1="13" x2="12" y2="9"></line>
                                <line x1="9" y1="2" x2="15" y2="2"></line>
                                <line x1="18.5" y1="6.5" x2="20" y2="5"></line>
                            </svg>
                        </span>
                    </h3>

                    <form className="perfil-card-body" onSubmit={alGuardarTiempos}>
                        <div className="config-grid-2">
                            <div className="perfil-campo">
                                <label htmlFor="config-plazo">Plazo de pago</label>
                                <input
                                    type="number"
                                    id="config-plazo"
                                    placeholder="Número de días"
                                    value={plazo}
                                    onChange={(e) => setPlazo(e.target.value)}
                                    disabled={cargando}
                                />
                            </div>
                            <div className="perfil-campo">
                                <label htmlFor="config-corte">Día de corte</label>
                                <input
                                    type="number"
                                    id="config-corte"
                                    placeholder="Día del mes (vacío = automático)"
                                    value={diaCorte}
                                    onChange={(e) => setDiaCorte(e.target.value)}
                                    disabled={cargando}
                                />
                            </div>
                        </div>

                        <div className="perfil-fila-editar">
                            <div className="perfil-campo perfil-campo-ancho">
                                <label htmlFor="config-antiguedad">Máxima antigüedad</label>
                                <input
                                    type="number"
                                    id="config-antiguedad"
                                    placeholder="Número de días (vacío = sin límite)"
                                    min="1"
                                    value={antiguedad}
                                    onChange={(e) => setAntiguedad(e.target.value)}
                                    disabled={cargando}
                                />
                            </div>
                            <button className="perfil-btn-editar" type="submit" disabled={cargando || guardandoTiempos}>
                                {guardandoTiempos ? 'Guardando…' : 'Editar'}
                            </button>
                        </div>
                    </form>
                </div>
            </section>
        </div>
    );
}
