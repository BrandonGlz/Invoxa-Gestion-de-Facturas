// Portado de OldFrontEnd/Components/login/volver_login.html (pantalla final
// del flujo de recuperación: confirma el cambio y regresa a login).
import { useNavigate } from 'react-router-dom';
import { imagenCirculosLogin, imagenNombreInvoxaLogin, imagenLogoInvoxaLogin, imagenPalomitaLogin } from '@/assets/imagenes/index.js';
import './ConfirmacionCambio.css';

export default function ConfirmacionCambio() {
    const navigate = useNavigate();

    return (
        <div className="login-body">
            <div className="div-login-tarjeta">
                <div className="div-login-izquierda">
                    <div className="div-login-logo">
                        <img src={imagenCirculosLogin} alt="Marca Invoxa" className="img-login-marca" />
                        <img src={imagenNombreInvoxaLogin} alt="Invoxa" className="img-login-logo" />
                    </div>

                    <div className="div-login-back">
                        <img src={imagenPalomitaLogin} alt="palomita" className="img-palomita" />
                        <h2 className="titulo-recuperar">¡Contraseña actualizada!</h2>
                        <p className="txt-descripcion">
                            Tu contraseña ha sido cambiada exitosamente. Ya puedes acceder a tu cuenta.
                        </p>
                        <button type="button" id="btn-recuperar" onClick={() => navigate('/login')}>
                            Volver a Iniciar Sesión
                        </button>
                    </div>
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
