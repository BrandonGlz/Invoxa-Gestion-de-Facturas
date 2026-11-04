// Portado de OldFrontEnd/Components/usuarios/{usuarios.html,Methods/usuarios.js}.
// Solo ADM (la ruta ya lo protege en App.jsx). Conserva: KPIs, tabla paginada
// por offset (página + tamaño fijo) con buscador que filtra en cliente sobre
// lo ya descargado, el alta en DOS PASOS SECUENCIALES con espera de 2000ms
// entre persona y usuario (a propósito, no optimizar a una sola llamada), el
// campo de contraseña condicional en edición (exige contraseña actual si se
// llena), y formatearUltimoAcceso vía servicios/fechas.js (fix de zona
// horaria del backend).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { enviar, obtener, parchar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { formatearFechaHoraLocal } from '../../servicios/fechas.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import Modal from '../../componentes/Modal.jsx';
import { iconoUsuarios, iconoUsuariosActivos } from '@/assets/iconos/usuarios/index.js';
import { iconoAgregar, iconoBusqueda, iconoDeshabilitado, iconoEditar, iconoHabilitado } from '@/assets/iconos/comunes/index.js';
import './Usuarios.css';

const ESPERA_ENTRE_PERSONA_Y_USUARIO_MS = 2000;
const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TAMANO_PAGINA = 50;

const FORMULARIO_VACIO = {
    nombrePila: '',
    primApell: '',
    segApell: '',
    correo: '',
    rol: 'ADM',
    estado: 'HAB',
    contrasena: '',
    contrasenaActual: '',
};

function esperar(ms) {
    return new Promise((resolver) => setTimeout(resolver, ms));
}

export default function Usuarios() {
    const [kpis, setKpis] = useState({ total_usuarios: 0, activos: 0, habilitados: 0, deshabilitados: 0 });
    const [usuarios, setUsuarios] = useState([]);
    const [pagina, setPagina] = useState(0);
    const [hayMas, setHayMas] = useState(false);
    const [cargando, setCargando] = useState(false);
    const [busqueda, setBusqueda] = useState('');

    const [modalAbierto, setModalAbierto] = useState(false);
    const [numEditando, setNumEditando] = useState(null);
    const [formulario, setFormulario] = useState(FORMULARIO_VACIO);
    const [correoInvalido, setCorreoInvalido] = useState(false);
    const [guardando, setGuardando] = useState(false);
    const [textoBoton, setTextoBoton] = useState('Guardar');

    const cargarKpis = useCallback(async (señal) => {
        try {
            const datos = await obtener(Endpoints.kpiUsuarios, { signal: señal });
            const info = Array.isArray(datos) ? datos[0] : datos;
            if (info) setKpis(info);
        } catch (error) {
            if (error.name !== 'AbortError') console.error('Error al cargar KPIs de usuarios:', error);
        }
    }, []);

    const cargarUsuarios = useCallback(async ({ reiniciar = true, señal } = {}) => {
        if (cargando) return;
        setCargando(true);

        const paginaBase = reiniciar ? 0 : pagina;
        const paginaSiguiente = paginaBase + 1;

        try {
            const datos = await obtener(
                `${Endpoints.usuariosTabla}?pagina=${paginaSiguiente}&tamano_pagina=${TAMANO_PAGINA}`,
                { signal: señal },
            );
            const resultados = Array.isArray(datos?.resultados) ? datos.resultados : [];

            setUsuarios((actual) => (reiniciar ? resultados : actual.concat(resultados)));
            setPagina(paginaSiguiente);
            setHayMas(Boolean(datos?.hay_mas));
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Error al cargar usuarios:', error);
            setHayMas(false);
        } finally {
            setCargando(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pagina]);

    useEffect(() => {
        const controlador = new AbortController();
        cargarKpis(controlador.signal);
        cargarUsuarios({ reiniciar: true, señal: controlador.signal });
        return () => controlador.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const usuariosFiltrados = useMemo(() => {
        const texto = busqueda.trim().toLowerCase();
        if (!texto) return usuarios;
        return usuarios.filter((u) => (
            (u.usuario || '').toLowerCase().includes(texto)
            || (u.nombre || '').toLowerCase().includes(texto)
            || (u.correo || '').toLowerCase().includes(texto)
        ));
    }, [usuarios, busqueda]);

    function actualizarCampo(campo, valor) {
        setFormulario((f) => ({ ...f, [campo]: valor }));
    }

    function abrirModalAgregar() {
        setNumEditando(null);
        setFormulario(FORMULARIO_VACIO);
        setCorreoInvalido(false);
        setModalAbierto(true);
    }

    async function abrirModalEditar(numUsuario) {
        try {
            const usuario = await obtener(Endpoints.usuario(numUsuario));
            setNumEditando(numUsuario);
            setFormulario({
                nombrePila: usuario.nombre_pila || '',
                primApell: usuario.prim_apell || '',
                segApell: usuario.seg_apell || '',
                correo: usuario.correo || '',
                rol: usuario.rol || 'ADM',
                estado: usuario.estado || 'HAB',
                contrasena: '',
                contrasenaActual: '',
            });
            setCorreoInvalido(false);
            setModalAbierto(true);
        } catch (error) {
            console.error('Error al cargar el usuario:', error);
            mostrarToast(`No se pudo cargar el usuario: ${error.message}`, 'error');
        }
    }

    function cerrarModal() {
        setModalAbierto(false);
    }

    function alCambiarCorreo(valor) {
        actualizarCampo('correo', valor);
        const limpio = valor.trim();
        setCorreoInvalido(Boolean(limpio) && !REGEX_CORREO.test(limpio));
    }

    async function guardarUsuario() {
        const nombrePila = formulario.nombrePila.trim();
        const primApell = formulario.primApell.trim();
        const segApell = formulario.segApell.trim();
        const correo = formulario.correo.trim();
        const contrasena = formulario.contrasena.trim();
        const contrasenaActual = formulario.contrasenaActual.trim();

        if (!nombrePila || !primApell || !segApell || !correo) {
            mostrarToast('Completa nombre, apellidos y correo del usuario.', 'error');
            return;
        }

        if (correo && !REGEX_CORREO.test(correo)) {
            setCorreoInvalido(true);
            mostrarToast('Revisa el formato del correo.', 'error');
            return;
        }

        if (!numEditando && !contrasena) {
            mostrarToast('Asigna una contraseña para el usuario nuevo.', 'error');
            return;
        }

        if (numEditando && contrasena && !contrasenaActual) {
            mostrarToast('Para cambiar la contraseña debes confirmar la contraseña actual del usuario.', 'error');
            return;
        }

        setGuardando(true);
        setTextoBoton('Guardando…');

        try {
            if (numEditando) {
                await parchar(Endpoints.usuario(numEditando), {
                    nombre_pila: nombrePila,
                    prim_apell: primApell,
                    seg_apell: segApell,
                    correo,
                    rol: formulario.rol,
                    estado: formulario.estado,
                    contrasena,
                    contrasena_actual: contrasenaActual,
                });
            } else {
                // Sin la persona no puede existir el usuario: primero se registra
                // la persona y, ya con su num confirmado, se crea el usuario
                // ligado a ella. Los dos pasos son secuenciales A PROPÓSITO, con
                // una espera explícita entre ambos.
                setTextoBoton('Guardando persona…');
                const { num_persona } = await enviar(Endpoints.usuariosPersona, {
                    nombre_pila: nombrePila,
                    prim_apell: primApell,
                    seg_apell: segApell,
                    correo,
                });

                await esperar(ESPERA_ENTRE_PERSONA_Y_USUARIO_MS);

                setTextoBoton('Guardando usuario…');
                await enviar(Endpoints.usuariosInsert, {
                    num_persona,
                    rol: formulario.rol,
                    estado: formulario.estado,
                    contrasena,
                });
            }

            cerrarModal();
            cargarKpis();
            cargarUsuarios({ reiniciar: true });
        } catch (error) {
            console.error('Error al guardar el usuario:', error);
            mostrarToast(`No se pudo guardar el usuario: ${error.message}`, 'error');
        } finally {
            setGuardando(false);
            setTextoBoton('Guardar');
        }
    }

    const mostrarFilaContrasenaActual = Boolean(numEditando) && formulario.contrasena.trim().length > 0;

    return (
        <>
            <div className="invoxa-card invoxa-usuarios-toolbar">
                <div className="invoxa-caja-busqueda">
                    <img src={iconoBusqueda} alt="Buscar" />
                    <input
                        type="text"
                        placeholder="Buscar por usuario, nombre o email"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                    />
                </div>

                <button className="invoxa-btn invoxa-btn-agregar invoxa-btn-pill" type="button" onClick={abrirModalAgregar}>
                    <img src={iconoAgregar} alt="Agregar" />
                    Agregar
                </button>
            </div>

            <div className="invoxa-card invoxa-usuarios-contenido">
                <div className="invoxa-kpi-fila invoxa-usuarios-kpis">
                    <div className="invoxa-kpi-card invoxa-kpi-azul">
                        <div className="invoxa-kpi-top">
                            <span className="invoxa-kpi-title">Total de usuarios</span>
                            <span className="invoxa-kpi-icon"><img src={iconoUsuarios} alt="Total de usuarios" /></span>
                        </div>
                        <p className="invoxa-kpi-value">{kpis.total_usuarios ?? 0}</p>
                    </div>

                    <div className="invoxa-kpi-card invoxa-kpi-gris">
                        <div className="invoxa-kpi-top">
                            <span className="invoxa-kpi-title">Usuarios activos</span>
                            <span className="invoxa-kpi-icon"><img src={iconoUsuariosActivos} alt="Usuarios activos" /></span>
                        </div>
                        <p className="invoxa-kpi-value">{kpis.activos ?? 0}</p>
                    </div>

                    <div className="invoxa-kpi-card invoxa-kpi-verde">
                        <div className="invoxa-kpi-top">
                            <span className="invoxa-kpi-title">Habilitados</span>
                            <span className="invoxa-kpi-icon"><img src={iconoHabilitado} alt="Habilitados" /></span>
                        </div>
                        <p className="invoxa-kpi-value">{kpis.habilitados ?? 0}</p>
                    </div>

                    <div className="invoxa-kpi-card invoxa-kpi-rojo">
                        <div className="invoxa-kpi-top">
                            <span className="invoxa-kpi-title">Deshabilitados</span>
                            <span className="invoxa-kpi-icon"><img src={iconoDeshabilitado} alt="Deshabilitados" /></span>
                        </div>
                        <p className="invoxa-kpi-value">{kpis.deshabilitados ?? 0}</p>
                    </div>
                </div>

                <div className="invoxa-tabla-silueta invoxa-usuarios-tabla-silueta">
                    <table className="invoxa-tabla">
                        <thead>
                            <tr>
                                <th>Usuario</th>
                                <th>Nombre</th>
                                <th>Último acceso</th>
                                <th>Email</th>
                                <th>Estado</th>
                                <th>Rol</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {usuariosFiltrados.length === 0 ? (
                                <tr className="invoxa-tabla-vacio">
                                    <td colSpan={7}>
                                        {cargando ? 'Cargando usuarios…' : 'No se encontraron usuarios.'}
                                    </td>
                                </tr>
                            ) : (
                                usuariosFiltrados.map((u) => (
                                    <tr key={u.num}>
                                        <td>{u.usuario}</td>
                                        <td>{u.nombre}</td>
                                        <td>{formatearFechaHoraLocal(u.ultimo_acceso)}</td>
                                        <td>{u.correo}</td>
                                        <td>
                                            <span className={`invoxa-badge-estado ${u.estado === 'Habilitado' ? 'invoxa-badge-verde' : 'invoxa-badge-rojo'}`}>
                                                {u.estado}
                                            </span>
                                        </td>
                                        <td>{u.rol}</td>
                                        <td>
                                            <div className="invoxa-acciones-celda">
                                                <button
                                                    className="invoxa-btn-accion"
                                                    type="button"
                                                    onClick={() => abrirModalEditar(u.num)}
                                                >
                                                    <img src={iconoEditar} alt="editar" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>

                    {hayMas && (
                        <div className="invoxa-cargar-mas">
                            <button
                                className="invoxa-btn invoxa-btn-secondary"
                                type="button"
                                disabled={cargando}
                                onClick={() => cargarUsuarios({ reiniciar: false })}
                            >
                                {cargando ? 'Cargando…' : 'Cargar más usuarios'}
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <Modal abierto={modalAbierto} onCerrar={cerrarModal} claseCard="invoxa-usuarios-modal">
                <h2 className="invoxa-form-titulo">{numEditando ? 'Editar usuario' : 'Agregar usuario'}</h2>

                <div className="invoxa-form-grid">
                    <label className="invoxa-campo">
                        <span>Nombre</span>
                        <input
                            type="text"
                            className="invoxa-input"
                            maxLength={20}
                            required
                            value={formulario.nombrePila}
                            onChange={(e) => actualizarCampo('nombrePila', e.target.value)}
                        />
                    </label>
                    <label className="invoxa-campo">
                        <span>Apellido paterno</span>
                        <input
                            type="text"
                            className="invoxa-input"
                            maxLength={20}
                            required
                            value={formulario.primApell}
                            onChange={(e) => actualizarCampo('primApell', e.target.value)}
                        />
                    </label>
                </div>

                <div className="invoxa-form-grid">
                    <label className="invoxa-campo">
                        <span>Apellido materno</span>
                        <input
                            type="text"
                            className="invoxa-input"
                            maxLength={20}
                            required
                            value={formulario.segApell}
                            onChange={(e) => actualizarCampo('segApell', e.target.value)}
                        />
                    </label>
                    <label className="invoxa-campo">
                        <span>Rol</span>
                        <select
                            className="invoxa-input"
                            value={formulario.rol}
                            onChange={(e) => actualizarCampo('rol', e.target.value)}
                        >
                            <option value="ADM">Administrador</option>
                            <option value="GGL">Gerente general</option>
                            <option value="GDA">Gerente de área</option>
                            <option value="CPP">Cuentas por pagar</option>
                        </select>
                    </label>
                </div>

                <label className="invoxa-campo">
                    <span>Correo electrónico</span>
                    <input
                        type="email"
                        className={`invoxa-input${correoInvalido ? ' invoxa-input-invalido' : ''}`}
                        maxLength={50}
                        required
                        value={formulario.correo}
                        onChange={(e) => alCambiarCorreo(e.target.value)}
                    />
                </label>

                <div className="invoxa-form-grid">
                    <label className="invoxa-campo">
                        <span>Estado</span>
                        <select
                            className="invoxa-input"
                            value={formulario.estado}
                            onChange={(e) => actualizarCampo('estado', e.target.value)}
                        >
                            <option value="HAB">Habilitado</option>
                            <option value="DES">Deshabilitado</option>
                        </select>
                    </label>
                    <label className="invoxa-campo">
                        <span>{numEditando ? 'Nueva contraseña (opcional)' : 'Contraseña'}</span>
                        <input
                            type="password"
                            className="invoxa-input"
                            maxLength={20}
                            autoComplete="new-password"
                            value={formulario.contrasena}
                            onChange={(e) => actualizarCampo('contrasena', e.target.value)}
                        />
                    </label>
                </div>

                {mostrarFilaContrasenaActual && (
                    <div className="invoxa-campo">
                        <span>Contraseña actual (para confirmar el cambio)</span>
                        <input
                            type="password"
                            className="invoxa-input"
                            maxLength={20}
                            autoComplete="current-password"
                            value={formulario.contrasenaActual}
                            onChange={(e) => actualizarCampo('contrasenaActual', e.target.value)}
                        />
                    </div>
                )}

                <div className="invoxa-form-acciones">
                    <button type="button" className="invoxa-btn invoxa-btn-secondary" onClick={cerrarModal}>
                        Cancelar
                    </button>
                    <button
                        type="button"
                        className="invoxa-btn invoxa-btn-agregar"
                        disabled={guardando}
                        onClick={guardarUsuario}
                    >
                        {textoBoton}
                    </button>
                </div>
            </Modal>
        </>
    );
}
