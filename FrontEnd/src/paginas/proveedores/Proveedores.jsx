// Portado de OldFrontEnd/Components/proveedores/{proveedores.html,Methods/proveedores.js}.
// Dos vistas dentro del mismo componente: listado de Proveedores (default) y
// gestión de Sucursales, alternadas por el query param `?vista=sucursales`
// que ahora manda el sidemenu (antes era un flag en sessionStorage leído solo
// al montar; aquí se re-evalúa en cada cambio de query, porque en una SPA de
// rutas el componente no se vuelve a montar al navegar entre las dos).
//
// RBAC: alta de proveedor/sucursal exclusiva de ADM (botones no se renderizan
// para otros roles); edición para rol GGL deja los campos de identidad
// (nombre/RFC/estado/sucursal) y "nueva sucursal" deshabilitados — solo puede
// tocar contactos, igual que el backend (ver GestionProveedoresService).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { obtener, enviar, parchar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import { useSesion } from '../../hooks/useSesion.js';
import { useRol } from '../../hooks/useRol.js';
import Modal from '../../componentes/Modal.jsx';
import { iconoAbajo, iconoArriba, iconoEliminar } from '@/assets/iconos/proveedores/index.js';
import {
    iconoAgregar,
    iconoBusqueda,
    iconoDeshabilitado,
    iconoEditar,
    iconoHabilitado,
    iconoTotalFacturas,
    iconoTotalProveedores,
} from '@/assets/iconos/comunes/index.js';
import './Proveedores.css';

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TAMANO_PAGINA = 50;

const FORMULARIO_PROVEEDOR_VACIO = { nombre: '', rfc: '', estado: 'HAB', sucursal: '' };
const FORMULARIO_NUEVA_SUCURSAL_VACIO = { nombre: '', rfc: '', celular: '', correo: '' };
const FORMULARIO_SUCURSAL_VACIO = { nombre: '', rfc: '', celular: '', correo: '' };

export default function Proveedores() {
    const [searchParams] = useSearchParams();
    const vista = searchParams.get('vista') === 'sucursales' ? 'sucursales' : 'proveedores';

    const { sesion } = useSesion();
    const { rolCodigo } = useRol();
    const puedeAgregar = rolCodigo === 'ADM';
    const soloContactos = rolCodigo === 'GGL';

    // ---- Vista Proveedores ----
    const [kpis, setKpis] = useState({ total_facturas: 0, total_proveedores: 0, habilitados: 0, deshabilitados: 0 });
    const [proveedores, setProveedores] = useState([]);
    const [paginaProveedores, setPaginaProveedores] = useState(0);
    const [hayMasProveedores, setHayMasProveedores] = useState(false);
    const [cargandoProveedores, setCargandoProveedores] = useState(false);
    const [busquedaProveedores, setBusquedaProveedores] = useState('');

    // Lista corta de sucursales para el <select> del modal de proveedor.
    const [sucursalesCortas, setSucursalesCortas] = useState([]);

    // ---- Vista Sucursales (gestión completa) ----
    const [kpisSucursales, setKpisSucursales] = useState({ total_sucursales: 0, con_proveedores: 0, sin_proveedores: 0, total_proveedores: 0 });
    const [sucursalesTabla, setSucursalesTabla] = useState([]);
    const [paginaSucursales, setPaginaSucursales] = useState(0);
    const [hayMasSucursales, setHayMasSucursales] = useState(false);
    const [cargandoSucursales, setCargandoSucursales] = useState(false);
    const [busquedaSucursales, setBusquedaSucursales] = useState('');

    // ---- Modal proveedor ----
    const [modalProveedorAbierto, setModalProveedorAbierto] = useState(false);
    const [numProveedorEditando, setNumProveedorEditando] = useState(null);
    const [formularioProveedor, setFormularioProveedor] = useState(FORMULARIO_PROVEEDOR_VACIO);
    const [contactos, setContactos] = useState([]);
    const [guardandoProveedor, setGuardandoProveedor] = useState(false);
    const contadorContacto = useRef(0);

    const [nuevaSucursalAbierta, setNuevaSucursalAbierta] = useState(false);
    const [formularioNuevaSucursal, setFormularioNuevaSucursal] = useState(FORMULARIO_NUEVA_SUCURSAL_VACIO);

    // ---- Modal sucursal (gestión) ----
    const [modalSucursalAbierto, setModalSucursalAbierto] = useState(false);
    const [numSucursalEditando, setNumSucursalEditando] = useState(null);
    const [formularioSucursal, setFormularioSucursal] = useState(FORMULARIO_SUCURSAL_VACIO);
    const [correoSucursalInvalido, setCorreoSucursalInvalido] = useState(false);
    const [guardandoSucursal, setGuardandoSucursal] = useState(false);

    // ---- Carga de datos ----

    const cargarKpis = useCallback(async (señal) => {
        try {
            const datos = await obtener(Endpoints.kpiProveedores, { signal: señal });
            const info = Array.isArray(datos) ? datos[0] : datos;
            if (info) setKpis(info);
        } catch (error) {
            if (error.name !== 'AbortError') console.error('Error al cargar KPIs de proveedores:', error);
        }
    }, []);

    const cargarProveedores = useCallback(async ({ reiniciar = true, señal } = {}) => {
        setCargandoProveedores(true);
        try {
            const paginaBase = reiniciar ? 0 : paginaProveedores;
            const siguiente = paginaBase + 1;
            const datos = await obtener(
                `${Endpoints.proveedoresTabla}?pagina=${siguiente}&tamano_pagina=${TAMANO_PAGINA}`,
                { signal: señal },
            );
            const resultados = Array.isArray(datos?.resultados) ? datos.resultados : [];
            setProveedores((actual) => (reiniciar ? resultados : actual.concat(resultados)));
            setPaginaProveedores(siguiente);
            setHayMasProveedores(Boolean(datos?.hay_mas));
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Error al cargar proveedores:', error);
            setHayMasProveedores(false);
        } finally {
            setCargandoProveedores(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [paginaProveedores]);

    const cargarSucursalesCortas = useCallback(async (seleccionar, señal) => {
        try {
            const datos = await obtener(Endpoints.proveedoresSucursales, { signal: señal });
            setSucursalesCortas(Array.isArray(datos) ? datos : []);
            if (seleccionar !== undefined) {
                setFormularioProveedor((f) => ({ ...f, sucursal: String(seleccionar) }));
            }
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('Error al cargar sucursales:', error);
                setSucursalesCortas([]);
            }
        }
    }, []);

    const cargarKpisSucursales = useCallback(async (señal) => {
        try {
            const datos = await obtener(Endpoints.kpiSucursales, { signal: señal });
            const info = Array.isArray(datos) ? datos[0] : datos;
            if (info) setKpisSucursales(info);
        } catch (error) {
            if (error.name !== 'AbortError') console.error('Error al cargar KPIs de sucursales:', error);
        }
    }, []);

    const cargarSucursalesTabla = useCallback(async ({ reiniciar = true, señal } = {}) => {
        setCargandoSucursales(true);
        try {
            const paginaBase = reiniciar ? 0 : paginaSucursales;
            const siguiente = paginaBase + 1;
            const datos = await obtener(
                `${Endpoints.sucursalesTabla}?pagina=${siguiente}&tamano_pagina=${TAMANO_PAGINA}`,
                { signal: señal },
            );
            const resultados = Array.isArray(datos?.resultados) ? datos.resultados : [];
            setSucursalesTabla((actual) => (reiniciar ? resultados : actual.concat(resultados)));
            setPaginaSucursales(siguiente);
            setHayMasSucursales(Boolean(datos?.hay_mas));
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Error al cargar la tabla de sucursales:', error);
            setHayMasSucursales(false);
        } finally {
            setCargandoSucursales(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [paginaSucursales]);

    // Carga inicial: igual que init() del original, trae TODO de una vez sin
    // importar qué vista está visible (para que cambiar de vista con el
    // sidemenu no dispare una carga adicional).
    useEffect(() => {
        const controlador = new AbortController();
        cargarKpis(controlador.signal);
        cargarProveedores({ reiniciar: true, señal: controlador.signal });
        cargarSucursalesCortas(undefined, controlador.signal);
        cargarKpisSucursales(controlador.signal);
        cargarSucursalesTabla({ reiniciar: true, señal: controlador.signal });
        return () => controlador.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const proveedoresFiltrados = useMemo(() => {
        const texto = busquedaProveedores.trim().toLowerCase();
        if (!texto) return proveedores;
        return proveedores.filter((p) => (
            (p.nombre || '').toLowerCase().includes(texto) || (p.correo || '').toLowerCase().includes(texto)
        ));
    }, [proveedores, busquedaProveedores]);

    const sucursalesFiltradas = useMemo(() => {
        const texto = busquedaSucursales.trim().toLowerCase();
        if (!texto) return sucursalesTabla;
        return sucursalesTabla.filter((s) => (
            (s.nombre || '').toLowerCase().includes(texto) || (s.rfc || '').toLowerCase().includes(texto)
        ));
    }, [sucursalesTabla, busquedaSucursales]);

    // ---- Contactos dinámicos ----

    function nuevoContacto(correo = '') {
        contadorContacto.current += 1;
        return { id: contadorContacto.current, correo, invalido: false };
    }

    function actualizarCorreoContacto(id, correo) {
        setContactos((lista) => lista.map((c) => (
            c.id === id ? { ...c, correo, invalido: Boolean(correo.trim()) && !REGEX_CORREO.test(correo.trim()) } : c
        )));
    }

    function eliminarContacto(id) {
        setContactos((lista) => lista.filter((c) => c.id !== id));
    }

    function subirContacto(id) {
        setContactos((lista) => {
            const indice = lista.findIndex((c) => c.id === id);
            if (indice <= 0) return lista;
            const copia = [...lista];
            [copia[indice - 1], copia[indice]] = [copia[indice], copia[indice - 1]];
            return copia;
        });
    }

    function bajarContacto(id) {
        setContactos((lista) => {
            const indice = lista.findIndex((c) => c.id === id);
            if (indice === -1 || indice >= lista.length - 1) return lista;
            const copia = [...lista];
            [copia[indice], copia[indice + 1]] = [copia[indice + 1], copia[indice]];
            return copia;
        });
    }

    function contactosSonValidos() {
        let todosValidos = true;
        setContactos((lista) => lista.map((c) => {
            const valor = c.correo.trim();
            const valido = !valor || REGEX_CORREO.test(valor);
            if (!valido) todosValidos = false;
            return { ...c, invalido: !valido };
        }));
        return todosValidos;
    }

    // ---- Modal proveedor ----

    function abrirModalAgregarProveedor() {
        setNumProveedorEditando(null);
        setFormularioProveedor(FORMULARIO_PROVEEDOR_VACIO);
        setContactos([nuevoContacto('')]);
        setNuevaSucursalAbierta(false);
        setFormularioNuevaSucursal(FORMULARIO_NUEVA_SUCURSAL_VACIO);
        setModalProveedorAbierto(true);
    }

    async function abrirModalEditarProveedor(numProveedor) {
        try {
            const proveedor = await obtener(Endpoints.proveedor(numProveedor));
            setNumProveedorEditando(numProveedor);
            setFormularioProveedor({
                nombre: proveedor.nombre || '',
                rfc: (proveedor.rfc || '').trim(),
                estado: proveedor.estado || 'HAB',
                sucursal: proveedor.sucursal ? String(proveedor.sucursal) : '',
            });
            const listaContactos = proveedor.contactos && proveedor.contactos.length > 0 ? proveedor.contactos : [''];
            setContactos(listaContactos.map((correo) => nuevoContacto(correo)));
            setNuevaSucursalAbierta(false);
            setFormularioNuevaSucursal(FORMULARIO_NUEVA_SUCURSAL_VACIO);
            setModalProveedorAbierto(true);
        } catch (error) {
            console.error('Error al cargar el proveedor:', error);
            mostrarToast(`No se pudo cargar el proveedor: ${error.message}`, 'error');
        }
    }

    function cerrarModalProveedor() {
        setModalProveedorAbierto(false);
        setNuevaSucursalAbierta(false);
        setFormularioNuevaSucursal(FORMULARIO_NUEVA_SUCURSAL_VACIO);
    }

    async function guardarNuevaSucursalInline() {
        const { nombre, rfc, celular, correo } = formularioNuevaSucursal;
        const nombreLimpio = nombre.trim();
        const celularLimpio = celular.trim();
        const correoLimpio = correo.trim();

        if (!nombreLimpio || !celularLimpio || !correoLimpio) {
            mostrarToast('Completa nombre, teléfono y correo de la sucursal.', 'error');
            return;
        }

        try {
            const resultado = await enviar(Endpoints.proveedoresSucursales, {
                nombre: nombreLimpio,
                rfc: rfc.trim(),
                num_celular: celularLimpio,
                correo: correoLimpio,
            });
            await cargarSucursalesCortas(resultado.num);
            setFormularioNuevaSucursal(FORMULARIO_NUEVA_SUCURSAL_VACIO);
            setNuevaSucursalAbierta(false);
        } catch (error) {
            console.error('Error al dar de alta la sucursal:', error);
            mostrarToast(`No se pudo dar de alta la sucursal: ${error.message}`, 'error');
        }
    }

    async function guardarProveedor() {
        const nombre = formularioProveedor.nombre.trim();
        const rfc = formularioProveedor.rfc.trim();

        if (!nombre || !rfc) {
            mostrarToast('Completa el nombre y el RFC del proveedor.', 'error');
            return;
        }

        if (!contactosSonValidos()) {
            mostrarToast('Revisa el formato de los correos de contacto.', 'error');
            return;
        }

        const payload = {
            nombre,
            rfc,
            estado: formularioProveedor.estado,
            sucursal: formularioProveedor.sucursal || null,
            contactos: contactos.map((c) => c.correo.trim()).filter(Boolean),
        };

        setGuardandoProveedor(true);
        try {
            if (numProveedorEditando) {
                await parchar(Endpoints.proveedor(numProveedorEditando), payload);
            } else {
                if (!sesion?.num) {
                    mostrarToast('No se pudo identificar tu sesión. Vuelve a iniciar sesión e intenta de nuevo.', 'error');
                    setGuardandoProveedor(false);
                    return;
                }
                // No se manda num_usuario: el backend lo toma siempre de la
                // sesión (num_usuario_de_sesion), nunca del cliente.
                await enviar(Endpoints.proveedoresInsert, payload);
            }

            cerrarModalProveedor();
            cargarKpis();
            cargarProveedores({ reiniciar: true });
        } catch (error) {
            console.error('Error al guardar el proveedor:', error);
            mostrarToast(`No se pudo guardar el proveedor: ${error.message}`, 'error');
        } finally {
            setGuardandoProveedor(false);
        }
    }

    // ---- Modal sucursal (gestión) ----

    function abrirModalAgregarSucursal() {
        setNumSucursalEditando(null);
        setFormularioSucursal(FORMULARIO_SUCURSAL_VACIO);
        setCorreoSucursalInvalido(false);
        setModalSucursalAbierto(true);
    }

    async function abrirModalEditarSucursal(numSucursal) {
        try {
            const sucursal = await obtener(Endpoints.sucursal(numSucursal));
            setNumSucursalEditando(numSucursal);
            setFormularioSucursal({
                nombre: sucursal.nombre || '',
                rfc: sucursal.rfc || '',
                celular: sucursal.num_celular || '',
                correo: sucursal.correo || '',
            });
            setCorreoSucursalInvalido(false);
            setModalSucursalAbierto(true);
        } catch (error) {
            console.error('Error al cargar la sucursal:', error);
            mostrarToast(`No se pudo cargar la sucursal: ${error.message}`, 'error');
        }
    }

    function cerrarModalSucursal() {
        setModalSucursalAbierto(false);
    }

    function alCambiarCorreoSucursal(valor) {
        setFormularioSucursal((f) => ({ ...f, correo: valor }));
        const limpio = valor.trim();
        setCorreoSucursalInvalido(Boolean(limpio) && !REGEX_CORREO.test(limpio));
    }

    async function guardarSucursal() {
        const nombre = formularioSucursal.nombre.trim();
        const rfc = formularioSucursal.rfc.trim();
        const celular = formularioSucursal.celular.trim();
        const correo = formularioSucursal.correo.trim();

        if (!nombre) {
            mostrarToast('Completa el nombre de la sucursal.', 'error');
            return;
        }

        if (correo && !REGEX_CORREO.test(correo)) {
            setCorreoSucursalInvalido(true);
            mostrarToast('Revisa el formato del correo.', 'error');
            return;
        }

        const payload = { nombre, rfc, num_celular: celular, correo };

        setGuardandoSucursal(true);
        try {
            if (numSucursalEditando) {
                await parchar(Endpoints.sucursal(numSucursalEditando), payload);
            } else {
                await enviar(Endpoints.sucursalesInsert, payload);
            }

            cerrarModalSucursal();
            cargarKpisSucursales();
            cargarSucursalesTabla({ reiniciar: true });
            // La sucursal nueva/editada también debe reflejarse en el <select>
            // del modal de proveedor.
            cargarSucursalesCortas();
        } catch (error) {
            console.error('Error al guardar la sucursal:', error);
            mostrarToast(`No se pudo guardar la sucursal: ${error.message}`, 'error');
        } finally {
            setGuardandoSucursal(false);
        }
    }

    return (
        <>
            {vista === 'proveedores' ? (
                <div id="vistaProveedores">
                    <div className="invoxa-card invoxa-proveedores-toolbar">
                        <div className="invoxa-caja-busqueda">
                            <img src={iconoBusqueda} alt="Buscar" />
                            <input
                                type="text"
                                placeholder="Buscar por nombre o email"
                                value={busquedaProveedores}
                                onChange={(e) => setBusquedaProveedores(e.target.value)}
                            />
                        </div>

                        {puedeAgregar && (
                            <button
                                className="invoxa-btn invoxa-btn-agregar invoxa-btn-pill"
                                type="button"
                                onClick={abrirModalAgregarProveedor}
                            >
                                <img src={iconoAgregar} alt="Agregar" />
                                Agregar
                            </button>
                        )}
                    </div>

                    <div className="invoxa-card invoxa-proveedores-contenido">
                        <div className="invoxa-kpi-fila invoxa-proveedores-kpis">
                            <div className="invoxa-kpi-card invoxa-kpi-azul">
                                <div className="invoxa-kpi-top">
                                    <span className="invoxa-kpi-title">Total de facturas</span>
                                    <span className="invoxa-kpi-icon"><img src={iconoTotalFacturas} alt="Total de facturas" /></span>
                                </div>
                                <p className="invoxa-kpi-value">{kpis.total_facturas ?? 0}</p>
                            </div>
                            <div className="invoxa-kpi-card invoxa-kpi-gris">
                                <div className="invoxa-kpi-top">
                                    <span className="invoxa-kpi-title">Proveedores</span>
                                    <span className="invoxa-kpi-icon"><img src={iconoTotalProveedores} alt="Proveedores" /></span>
                                </div>
                                <p className="invoxa-kpi-value">{kpis.total_proveedores ?? 0}</p>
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

                        <div className="invoxa-tabla-silueta invoxa-proveedores-tabla-silueta">
                            <table className="invoxa-tabla">
                                <thead>
                                    <tr>
                                        <th>Nombre</th>
                                        <th>RFC</th>
                                        <th>Email</th>
                                        <th>Estado</th>
                                        <th>Facturas</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {proveedoresFiltrados.length === 0 ? (
                                        <tr className="invoxa-tabla-vacio">
                                            <td colSpan={6}>
                                                {cargandoProveedores ? 'Cargando proveedores…' : 'No se encontraron proveedores.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        proveedoresFiltrados.map((p) => (
                                            <tr key={p.num}>
                                                <td>{p.nombre}</td>
                                                <td>{p.rfc}</td>
                                                <td>{p.correo}</td>
                                                <td>
                                                    <span className={`invoxa-badge-estado ${p.estado === 'Habilitado' ? 'invoxa-badge-verde' : 'invoxa-badge-rojo'}`}>
                                                        {p.estado}
                                                    </span>
                                                </td>
                                                <td>{p.facturas ?? 0}</td>
                                                <td>
                                                    <div className="invoxa-acciones-celda">
                                                        <button
                                                            className="invoxa-btn-accion"
                                                            type="button"
                                                            onClick={() => abrirModalEditarProveedor(p.num)}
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

                            {hayMasProveedores && (
                                <div className="invoxa-cargar-mas">
                                    <button
                                        className="invoxa-btn invoxa-btn-secondary"
                                        type="button"
                                        disabled={cargandoProveedores}
                                        onClick={() => cargarProveedores({ reiniciar: false })}
                                    >
                                        {cargandoProveedores ? 'Cargando…' : 'Cargar más proveedores'}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                <div id="vistaSucursales">
                    <div className="invoxa-card invoxa-proveedores-toolbar">
                        <div className="invoxa-caja-busqueda">
                            <img src={iconoBusqueda} alt="Buscar" />
                            <input
                                type="text"
                                placeholder="Buscar por nombre o RFC"
                                value={busquedaSucursales}
                                onChange={(e) => setBusquedaSucursales(e.target.value)}
                            />
                        </div>

                        {puedeAgregar && (
                            <button
                                className="invoxa-btn invoxa-btn-agregar invoxa-btn-pill"
                                type="button"
                                onClick={abrirModalAgregarSucursal}
                            >
                                <img src={iconoAgregar} alt="Agregar" />
                                Agregar
                            </button>
                        )}
                    </div>

                    <div className="invoxa-card invoxa-proveedores-contenido">
                        <div className="invoxa-kpi-fila invoxa-proveedores-kpis">
                            <div className="invoxa-kpi-card invoxa-kpi-azul">
                                <div className="invoxa-kpi-top">
                                    <span className="invoxa-kpi-title">Total de sucursales</span>
                                    <span className="invoxa-kpi-icon"><img src={iconoTotalProveedores} alt="Total de sucursales" /></span>
                                </div>
                                <p className="invoxa-kpi-value">{kpisSucursales.total_sucursales ?? 0}</p>
                            </div>
                            <div className="invoxa-kpi-card invoxa-kpi-gris">
                                <div className="invoxa-kpi-top">
                                    <span className="invoxa-kpi-title">Con proveedores</span>
                                    <span className="invoxa-kpi-icon"><img src={iconoHabilitado} alt="Con proveedores" /></span>
                                </div>
                                <p className="invoxa-kpi-value">{kpisSucursales.con_proveedores ?? 0}</p>
                            </div>
                            <div className="invoxa-kpi-card invoxa-kpi-verde">
                                <div className="invoxa-kpi-top">
                                    <span className="invoxa-kpi-title">Sin proveedores</span>
                                    <span className="invoxa-kpi-icon"><img src={iconoDeshabilitado} alt="Sin proveedores" /></span>
                                </div>
                                <p className="invoxa-kpi-value">{kpisSucursales.sin_proveedores ?? 0}</p>
                            </div>
                            <div className="invoxa-kpi-card invoxa-kpi-rojo">
                                <div className="invoxa-kpi-top">
                                    <span className="invoxa-kpi-title">Total de proveedores</span>
                                    <span className="invoxa-kpi-icon"><img src={iconoTotalFacturas} alt="Total de proveedores" /></span>
                                </div>
                                <p className="invoxa-kpi-value">{kpisSucursales.total_proveedores ?? 0}</p>
                            </div>
                        </div>

                        <div className="invoxa-tabla-silueta invoxa-proveedores-tabla-silueta">
                            <table className="invoxa-tabla">
                                <thead>
                                    <tr>
                                        <th>Nombre</th>
                                        <th>RFC</th>
                                        <th>Celular</th>
                                        <th>Correo</th>
                                        <th>Proveedores</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sucursalesFiltradas.length === 0 ? (
                                        <tr className="invoxa-tabla-vacio">
                                            <td colSpan={6}>
                                                {cargandoSucursales ? 'Cargando sucursales…' : 'No se encontraron sucursales.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        sucursalesFiltradas.map((s) => (
                                            <tr key={s.num}>
                                                <td>{s.nombre}</td>
                                                <td>{s.rfc}</td>
                                                <td>{s.num_celular}</td>
                                                <td>{s.correo}</td>
                                                <td>{s.proveedores ?? 0}</td>
                                                <td>
                                                    <div className="invoxa-acciones-celda">
                                                        <button
                                                            className="invoxa-btn-accion"
                                                            type="button"
                                                            onClick={() => abrirModalEditarSucursal(s.num)}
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

                            {hayMasSucursales && (
                                <div className="invoxa-cargar-mas">
                                    <button
                                        className="invoxa-btn invoxa-btn-secondary"
                                        type="button"
                                        disabled={cargandoSucursales}
                                        onClick={() => cargarSucursalesTabla({ reiniciar: false })}
                                    >
                                        {cargandoSucursales ? 'Cargando…' : 'Cargar más sucursales'}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ---- Modal agregar/editar proveedor ---- */}
            <Modal abierto={modalProveedorAbierto} onCerrar={cerrarModalProveedor} claseCard="invoxa-proveedores-modal">
                <h2 className="invoxa-form-titulo">{numProveedorEditando ? 'Editar proveedor' : 'Agregar proveedor'}</h2>

                <label className="invoxa-campo">
                    <span>Nombre o Razón social</span>
                    <input
                        type="text"
                        className="invoxa-input"
                        maxLength={50}
                        required
                        disabled={soloContactos}
                        value={formularioProveedor.nombre}
                        onChange={(e) => setFormularioProveedor((f) => ({ ...f, nombre: e.target.value }))}
                    />
                </label>

                <div className="invoxa-form-grid">
                    <label className="invoxa-campo">
                        <span>RFC</span>
                        <input
                            type="text"
                            className="invoxa-input"
                            maxLength={13}
                            required
                            disabled={soloContactos}
                            value={formularioProveedor.rfc}
                            onChange={(e) => setFormularioProveedor((f) => ({ ...f, rfc: e.target.value }))}
                        />
                    </label>
                    <label className="invoxa-campo">
                        <span>Estado</span>
                        <select
                            className="invoxa-input"
                            disabled={soloContactos}
                            value={formularioProveedor.estado}
                            onChange={(e) => setFormularioProveedor((f) => ({ ...f, estado: e.target.value }))}
                        >
                            <option value="HAB">Habilitado</option>
                            <option value="DES">Deshabilitado</option>
                        </select>
                    </label>
                </div>

                <div className="invoxa-campo invoxa-proveedores-sucursal-campo">
                    <span>Sucursal</span>
                    <div className="invoxa-proveedores-sucursal-fila">
                        <select
                            className="invoxa-input"
                            disabled={soloContactos}
                            value={formularioProveedor.sucursal}
                            onChange={(e) => setFormularioProveedor((f) => ({ ...f, sucursal: e.target.value }))}
                        >
                            <option value="">Sin sucursal</option>
                            {sucursalesCortas.map((s) => (
                                <option key={s.num} value={s.num}>{s.nombre}</option>
                            ))}
                        </select>
                        <button
                            type="button"
                            className="invoxa-btn-filtro invoxa-btn-filtro-oscuro"
                            title="Dar de alta una sucursal nueva"
                            disabled={soloContactos}
                            onClick={() => setNuevaSucursalAbierta((v) => !v)}
                        >
                            <img src={iconoAgregar} alt="Nueva sucursal" />
                        </button>
                    </div>

                    {nuevaSucursalAbierta && (
                        <div className="invoxa-proveedores-sucursal-nueva">
                            <div className="invoxa-form-grid">
                                <label className="invoxa-campo">
                                    <span>Nombre de la sucursal</span>
                                    <input
                                        type="text"
                                        className="invoxa-input"
                                        maxLength={20}
                                        value={formularioNuevaSucursal.nombre}
                                        onChange={(e) => setFormularioNuevaSucursal((f) => ({ ...f, nombre: e.target.value }))}
                                    />
                                </label>
                                <label className="invoxa-campo">
                                    <span>RFC (opcional)</span>
                                    <input
                                        type="text"
                                        className="invoxa-input"
                                        maxLength={13}
                                        value={formularioNuevaSucursal.rfc}
                                        onChange={(e) => setFormularioNuevaSucursal((f) => ({ ...f, rfc: e.target.value }))}
                                    />
                                </label>
                            </div>
                            <div className="invoxa-form-grid">
                                <label className="invoxa-campo">
                                    <span>Teléfono</span>
                                    <input
                                        type="text"
                                        className="invoxa-input"
                                        maxLength={10}
                                        value={formularioNuevaSucursal.celular}
                                        onChange={(e) => setFormularioNuevaSucursal((f) => ({ ...f, celular: e.target.value }))}
                                    />
                                </label>
                                <label className="invoxa-campo">
                                    <span>Correo</span>
                                    <input
                                        type="email"
                                        className="invoxa-input"
                                        value={formularioNuevaSucursal.correo}
                                        onChange={(e) => setFormularioNuevaSucursal((f) => ({ ...f, correo: e.target.value }))}
                                    />
                                </label>
                            </div>
                            <div className="invoxa-form-acciones">
                                <button
                                    type="button"
                                    className="invoxa-btn invoxa-btn-secondary"
                                    onClick={() => { setFormularioNuevaSucursal(FORMULARIO_NUEVA_SUCURSAL_VACIO); setNuevaSucursalAbierta(false); }}
                                >
                                    Cancelar
                                </button>
                                <button type="button" className="invoxa-btn invoxa-btn-agregar" onClick={guardarNuevaSucursalInline}>
                                    Dar de alta
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                <hr className="invoxa-proveedores-separador" />

                <div className="invoxa-campo">
                    <span>Contactos</span>
                    <div className="invoxa-proveedores-contactos-lista">
                        {contactos.map((c, indice) => (
                            <div className="invoxa-proveedores-contacto-fila" key={c.id}>
                                <div className="invoxa-proveedores-contacto-campo">
                                    <input
                                        type="email"
                                        className={`invoxa-input${c.invalido ? ' invoxa-input-invalido' : ''}`}
                                        placeholder="contacto@proveedor.com"
                                        value={c.correo}
                                        onChange={(e) => actualizarCorreoContacto(c.id, e.target.value)}
                                    />
                                    <span className="invoxa-proveedores-contacto-mensaje-error">
                                        {c.invalido ? 'Formato de correo inválido.' : ''}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    className="invoxa-proveedores-contacto-accion invoxa-proveedores-eliminar"
                                    title="Eliminar"
                                    onClick={() => eliminarContacto(c.id)}
                                >
                                    <img src={iconoEliminar} alt="Eliminar" />
                                </button>
                                <button
                                    type="button"
                                    className="invoxa-proveedores-contacto-accion"
                                    title="Subir"
                                    disabled={indice === 0}
                                    onClick={() => subirContacto(c.id)}
                                >
                                    <img src={iconoArriba} alt="Subir" />
                                </button>
                                <button
                                    type="button"
                                    className="invoxa-proveedores-contacto-accion"
                                    title="Bajar"
                                    disabled={indice === contactos.length - 1}
                                    onClick={() => bajarContacto(c.id)}
                                >
                                    <img src={iconoAbajo} alt="Bajar" />
                                </button>
                            </div>
                        ))}
                    </div>
                    <button
                        type="button"
                        className="invoxa-proveedores-agregar-contacto"
                        onClick={() => setContactos((lista) => [...lista, nuevoContacto('')])}
                    >
                        <span className="invoxa-proveedores-icono-oscuro">
                            <img src={iconoAgregar} alt="Agregar contacto" />
                        </span>
                        Agregar otro correo
                    </button>
                </div>

                <div className="invoxa-form-acciones">
                    <button type="button" className="invoxa-btn invoxa-btn-secondary" onClick={cerrarModalProveedor}>
                        Cancelar
                    </button>
                    <button
                        type="button"
                        className="invoxa-btn invoxa-btn-agregar"
                        disabled={guardandoProveedor}
                        onClick={guardarProveedor}
                    >
                        {guardandoProveedor ? 'Guardando…' : 'Guardar'}
                    </button>
                </div>
            </Modal>

            {/* ---- Modal agregar/editar sucursal (gestión completa) ---- */}
            <Modal abierto={modalSucursalAbierto} onCerrar={cerrarModalSucursal} claseCard="invoxa-proveedores-modal">
                <h2 className="invoxa-form-titulo">{numSucursalEditando ? 'Editar sucursal' : 'Agregar sucursal'}</h2>

                <label className="invoxa-campo">
                    <span>Nombre</span>
                    <input
                        type="text"
                        className="invoxa-input"
                        maxLength={20}
                        required
                        value={formularioSucursal.nombre}
                        onChange={(e) => setFormularioSucursal((f) => ({ ...f, nombre: e.target.value }))}
                    />
                </label>

                <div className="invoxa-form-grid">
                    <label className="invoxa-campo">
                        <span>RFC</span>
                        <input
                            type="text"
                            className="invoxa-input"
                            maxLength={13}
                            value={formularioSucursal.rfc}
                            onChange={(e) => setFormularioSucursal((f) => ({ ...f, rfc: e.target.value }))}
                        />
                    </label>
                    <label className="invoxa-campo">
                        <span>Celular</span>
                        <input
                            type="text"
                            className="invoxa-input"
                            maxLength={10}
                            value={formularioSucursal.celular}
                            onChange={(e) => setFormularioSucursal((f) => ({ ...f, celular: e.target.value }))}
                        />
                    </label>
                </div>

                <label className="invoxa-campo">
                    <span>Correo</span>
                    <input
                        type="email"
                        className={`invoxa-input${correoSucursalInvalido ? ' invoxa-input-invalido' : ''}`}
                        maxLength={50}
                        value={formularioSucursal.correo}
                        onChange={(e) => alCambiarCorreoSucursal(e.target.value)}
                    />
                    <span className="invoxa-proveedores-contacto-mensaje-error">
                        {correoSucursalInvalido ? 'Formato de correo inválido.' : ''}
                    </span>
                </label>

                <div className="invoxa-form-acciones">
                    <button type="button" className="invoxa-btn invoxa-btn-secondary" onClick={cerrarModalSucursal}>
                        Cancelar
                    </button>
                    <button
                        type="button"
                        className="invoxa-btn invoxa-btn-agregar"
                        disabled={guardandoSucursal}
                        onClick={guardarSucursal}
                    >
                        {guardandoSucursal ? 'Guardando…' : 'Guardar'}
                    </button>
                </div>
            </Modal>
        </>
    );
}
