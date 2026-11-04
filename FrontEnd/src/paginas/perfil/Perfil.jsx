// Portado de OldFrontEnd/Components/perfil/{perfil.html,Methods/perfil.js}.
// Conserva: los datos se pintan desde la sesión (sessionStorage), no desde un
// GET a /perfil/<num>/ — el original nunca llamaba a ese endpoint, solo al
// PATCH de datos y al PATCH de contraseña; se preserva tal cual. Tras editar
// datos personales, se actualiza la sesión vía SesionContexto.actualizarSesion
// (reemplaza el evento 'invoxa:sesion-actualizada' + guardarSesion() manual).
// El botón "volver" (flecha) no tenía handler en el original: se deja igual,
// decorativo.
import { useState } from 'react';
import { parchar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import { useSesion } from '../../hooks/useSesion.js';
import { imagenFotoPerfil } from '@/assets/imagenes/index.js';
import './Perfil.css';

const REGEX_CONTRASENA = /^(?=.*[A-Z])(?=.*\d).{8,20}$/;

function nombreCompleto(sesion) {
    return [sesion.nombre_pila, sesion.prim_apell, sesion.seg_apell].filter(Boolean).join(' ') || sesion.usuario || 'Usuario';
}

export default function Perfil() {
    const { sesion, actualizarSesion } = useSesion();

    const [nombrePila, setNombrePila] = useState(sesion?.nombre_pila || '');
    const [primApell, setPrimApell] = useState(sesion?.prim_apell || '');
    const [segApell, setSegApell] = useState(sesion?.seg_apell || '');
    const [correo, setCorreo] = useState(sesion?.correo || '');
    const [guardandoInfo, setGuardandoInfo] = useState(false);

    const [contrasenaActual, setContrasenaActual] = useState('');
    const [contrasenaNueva, setContrasenaNueva] = useState('');
    const [mostrarActual, setMostrarActual] = useState(false);
    const [guardandoContrasena, setGuardandoContrasena] = useState(false);

    if (!sesion) return null;

    async function alGuardarInfo(e) {
        e.preventDefault();

        const nombre = nombrePila.trim();
        const paterno = primApell.trim();
        const materno = segApell.trim();
        const correoLimpio = correo.trim();

        if (!nombre || !paterno || !materno || !correoLimpio) {
            mostrarToast('Completa nombre, ambos apellidos y correo antes de guardar.', 'error');
            return;
        }

        setGuardandoInfo(true);
        try {
            const perfilActualizado = await parchar(Endpoints.perfil(sesion.num), {
                nombre_pila: nombre,
                prim_apell: paterno,
                seg_apell: materno,
                correo: correoLimpio,
            });
            actualizarSesion(perfilActualizado);
            mostrarToast('Datos personales actualizados correctamente.', 'exito');
        } catch (error) {
            console.error('Error al actualizar datos personales:', error);
            mostrarToast(`No se pudieron guardar los cambios: ${error.message}`, 'error');
        } finally {
            setGuardandoInfo(false);
        }
    }

    async function alGuardarContrasena(e) {
        e.preventDefault();

        if (!contrasenaActual || !contrasenaNueva) {
            mostrarToast('Captura tu contraseña actual y la nueva contraseña.', 'error');
            return;
        }

        if (!REGEX_CONTRASENA.test(contrasenaNueva)) {
            mostrarToast('La nueva contraseña debe tener entre 8 y 20 caracteres, con al menos una mayúscula y un número.', 'error');
            return;
        }

        setGuardandoContrasena(true);
        try {
            // El backend exige la contraseña actual como confirmación de
            // identidad y responde 401 si no coincide — ese mensaje llega tal
            // cual en error.message (mensajeErrorSeguro solo genera un texto
            // genérico para 5xx, no para 401).
            await parchar(Endpoints.perfilContrasena(sesion.num), {
                contrasena_actual: contrasenaActual,
                contrasena_nueva: contrasenaNueva,
            }, { esAutenticacion: true });

            setContrasenaActual('');
            setContrasenaNueva('');
            mostrarToast('Contraseña actualizada correctamente.', 'exito');
        } catch (error) {
            console.error('Error al actualizar la contraseña:', error);
            mostrarToast(`No se pudo actualizar la contraseña: ${error.message}`, 'error');
        } finally {
            setGuardandoContrasena(false);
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

                <div className="perfil-avatar">
                    <img src={imagenFotoPerfil} alt="Foto de perfil" />
                </div>

                <h2 className="perfil-nombre">{nombreCompleto(sesion)}</h2>
                <p className="perfil-rol">{sesion.rol || ''}</p>

                <p className="perfil-miembro">Miembro desde enero 2026</p>
            </aside>

            <section className="perfil-detalle">
                <div className="perfil-card">
                    <h3 className="perfil-card-titulo">
                        Informacion personal
                        <span className="perfil-card-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                                <circle cx="12" cy="7" r="4"></circle>
                            </svg>
                        </span>
                    </h3>

                    <form className="perfil-card-body" onSubmit={alGuardarInfo}>
                        <div className="perfil-grid-3">
                            <div className="perfil-campo">
                                <label htmlFor="perfil-nombre-input">Nombre</label>
                                <input
                                    type="text"
                                    id="perfil-nombre-input"
                                    placeholder="Nombre"
                                    value={nombrePila}
                                    onChange={(e) => setNombrePila(e.target.value)}
                                />
                            </div>
                            <div className="perfil-campo">
                                <label htmlFor="perfil-apellido-paterno">Apellido paterno</label>
                                <input
                                    type="text"
                                    id="perfil-apellido-paterno"
                                    placeholder="Primer apellido"
                                    value={primApell}
                                    onChange={(e) => setPrimApell(e.target.value)}
                                />
                            </div>
                            <div className="perfil-campo">
                                <label htmlFor="perfil-apellido-materno">Apellido materno</label>
                                <input
                                    type="text"
                                    id="perfil-apellido-materno"
                                    placeholder="Segundo apellido"
                                    value={segApell}
                                    onChange={(e) => setSegApell(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="perfil-fila-editar">
                            <div className="perfil-campo perfil-campo-ancho">
                                <label htmlFor="perfil-correo">Correo electrónico</label>
                                <input
                                    type="email"
                                    id="perfil-correo"
                                    placeholder="correo@electrónico.com"
                                    value={correo}
                                    onChange={(e) => setCorreo(e.target.value)}
                                />
                            </div>
                            <button className="perfil-btn-editar" type="submit" disabled={guardandoInfo}>
                                {guardandoInfo ? 'Guardando…' : 'Editar'}
                            </button>
                        </div>
                    </form>
                </div>

                <div className="perfil-card">
                    <h3 className="perfil-card-titulo">
                        Seguridad y contraseña
                        <span className="perfil-card-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                            </svg>
                        </span>
                    </h3>

                    <form className="perfil-card-body" onSubmit={alGuardarContrasena}>
                        <div className="perfil-campo">
                            <label htmlFor="perfil-password-actual">Contraseña actual</label>
                            <div className="perfil-input-pass">
                                <input
                                    type={mostrarActual ? 'text' : 'password'}
                                    id="perfil-password-actual"
                                    value={contrasenaActual}
                                    onChange={(e) => setContrasenaActual(e.target.value)}
                                />
                                <button
                                    className="perfil-ojo"
                                    type="button"
                                    aria-label="Mostrar contraseña"
                                    onClick={() => setMostrarActual((v) => !v)}
                                >
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                        <circle cx="12" cy="12" r="3"></circle>
                                    </svg>
                                </button>
                            </div>
                        </div>

                        <div className="perfil-fila-editar">
                            <div className="perfil-campo perfil-campo-ancho">
                                <label htmlFor="perfil-password-nueva">Nueva contraseña</label>
                                <input
                                    type="password"
                                    id="perfil-password-nueva"
                                    placeholder="Debe de contener 8 caracteres, una mayuscula y un numero"
                                    value={contrasenaNueva}
                                    onChange={(e) => setContrasenaNueva(e.target.value)}
                                />
                            </div>
                            <button className="perfil-btn-editar" type="submit" disabled={guardandoContrasena}>
                                {guardandoContrasena ? 'Guardando…' : 'Editar'}
                            </button>
                        </div>
                    </form>
                </div>
            </section>
        </div>
    );
}
