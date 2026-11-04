// Portado de OldFrontEnd/Components/login/{nueva_contra.html,Methods/nueva_contra.js}.
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { enviar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { imagenCirculosLogin, imagenNombreInvoxaLogin, imagenLogoInvoxaLogin } from '@/assets/imagenes/index.js';
import './Login.css';

const CLAVE_RECOVERY_EMAIL = 'invoxa_recovery_email';

export default function NuevaContrasena() {
    const navigate = useNavigate();
    const [codigo, setCodigo] = useState('');
    const [nuevaContra, setNuevaContra] = useState('');
    const [error, setError] = useState('');
    const [enviando, setEnviando] = useState(false);

    async function alEnviar(e) {
        e.preventDefault();
        const correo = sessionStorage.getItem(CLAVE_RECOVERY_EMAIL);
        if (!correo) {
            setError('Sesión inválida. Vuelve a solicitar el código.');
            return;
        }
        if (!codigo.trim() || !nuevaContra.trim()) return;

        setError('');
        setEnviando(true);
        try {
            const respuesta = await enviar(
                Endpoints.actualizarPassword,
                { correo, codigo: codigo.trim(), nuevaContra: nuevaContra.trim() },
                { esAutenticacion: true },
            );

            if (respuesta?.exito) {
                sessionStorage.removeItem(CLAVE_RECOVERY_EMAIL);
                navigate('/contrasena-actualizada');
            }
        } catch (err) {
            setError(err.message || 'Fallo en la comunicación con el servidor.');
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

                    <h2 className="titulo-recuperar">Crear nueva contraseña</h2>
                    <p className="txt-descripcion">
                        Ingresa el código que enviamos a tu correo para crear una nueva contraseña.
                    </p>

                    <form id="frm-recuperar" onSubmit={alEnviar}>
                        <div className="div-campo">
                            <label htmlFor="inp-validacion-cod" className="lbl-campo">Código de validación</label>
                            <input
                                type="text"
                                id="inp-validacion-cod"
                                name="validacion-cod"
                                placeholder="Ingresa el código de validación"
                                value={codigo}
                                onChange={(e) => setCodigo(e.target.value)}
                                required
                            />

                            <label htmlFor="inp-nueva" className="lbl-campo">Nueva contraseña</label>
                            <input
                                type="password"
                                id="inp-nueva"
                                name="nueva"
                                placeholder="Ingresa tu nueva contraseña"
                                value={nuevaContra}
                                onChange={(e) => setNuevaContra(e.target.value)}
                                required
                            />
                        </div>

                        <div className="div-recuperar">
                            <Link to="/login" className="lnk-olvide">Volver a Iniciar Sesión</Link>
                        </div>

                        <div id="div-error-recuperar">{error}</div>

                        <button type="submit" id="btn-recuperar" disabled={enviando}>
                            {enviando ? 'Enviando…' : 'Enviar código'}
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
