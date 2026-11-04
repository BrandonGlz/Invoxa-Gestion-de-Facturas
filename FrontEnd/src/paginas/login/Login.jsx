// Portado de OldFrontEnd/Components/login/{login.html,Methods/login.js}.
// Antes era una página HTML aparte (fuera de Js/Main.js); aquí es la ruta
// pública "/login" de react-router. Conserva la validación de "next" (solo
// rutas relativas dentro del mismo origen, nunca un origen externo, para
// evitar un open redirect tras un login legítimo).
import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useSesion } from '../../hooks/useSesion.js';
import { enviar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { imagenCirculosLogin, imagenNombreInvoxaLogin, imagenLogoInvoxaLogin } from '@/assets/imagenes/index.js';
import './Login.css';

function destinoSeguro(next) {
    // Solo se acepta un "next" que sea una ruta relativa dentro del mismo
    // origen (empieza con "/", nunca "//" ni un esquema tipo "http:"): evita
    // que un link de login con next=https://sitio-malicioso.com redirija ahí
    // tras un login legítimo (open redirect).
    if (next && next.startsWith('/') && !next.startsWith('//')) return next;
    return '/dashboard';
}

export default function Login() {
    const { iniciarSesion } = useSesion();
    const navigate = useNavigate();
    const [parametros] = useSearchParams();

    const [usuario, setUsuario] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [enviando, setEnviando] = useState(false);

    async function alEnviar(e) {
        e.preventDefault();
        setError('');
        setEnviando(true);

        try {
            // El service devuelve [{ num, usuario, nombre_pila, prim_apell,
            // seg_apell, correo, rol, rol_codigo, debe_cambiar_contrasena }]
            // solo cuando las credenciales son válidas.
            const respuesta = await enviar(
                Endpoints.login,
                { usuario, contrasena: password },
                { esAutenticacion: true },
            );

            if (Array.isArray(respuesta) && respuesta.length > 0 && respuesta[0].num) {
                const datosSesion = respuesta[0];
                iniciarSesion(datosSesion);

                const destino = datosSesion.debe_cambiar_contrasena
                    ? '/perfil'
                    : destinoSeguro(parametros.get('next'));
                navigate(destino, { replace: true });
            } else {
                setError('Acceso denegado: Credenciales inválidas o usuario inactivo.');
            }
        } catch (err) {
            setError(err.message || 'Ocurrió un error al procesar la solicitud de acceso.');
        } finally {
            setEnviando(false);
        }
    }

    return (
        <div className="login-body">
            <div className="div-login-tarjeta">
                <div className="div-login-izquierda">
                    <div className="div-login-logo">
                        <img src={imagenCirculosLogin} alt="Marca Invoxa" className="img-login-marca" />
                        <img src={imagenNombreInvoxaLogin} alt="Invoxa" className="img-login-logo" />
                    </div>

                    <form id="frm-login" onSubmit={alEnviar}>
                        <div className="div-campo">
                            <label htmlFor="inp-usuario" className="lbl-campo">Usuario</label>
                            <input
                                type="text"
                                id="inp-usuario"
                                name="user"
                                placeholder="Ingresa tu usuario"
                                value={usuario}
                                onChange={(e) => setUsuario(e.target.value)}
                                required
                            />
                        </div>

                        <div className="div-campo">
                            <label htmlFor="inp-password" className="lbl-campo">Contraseña</label>
                            <input
                                type="password"
                                id="inp-password"
                                name="password"
                                placeholder="Ingresa tu contraseña"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </div>

                        <div className="div-recuperar">
                            <Link to="/recuperar-contrasena" className="lnk-olvide">Olvidé mi contraseña</Link>
                        </div>

                        <div id="div-error-login">{error}</div>

                        <button type="submit" id="btn-login" disabled={enviando}>
                            {enviando ? 'Ingresando…' : 'Iniciar sesión'}
                        </button>
                    </form>
                </div>

                <div className="div-login-derecha">
                    <div className="div-login-panel">
                        <div className="div-login-icono">
                            <img src={imagenLogoInvoxaLogin} alt="Invoxa" className="img-login-icono" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
