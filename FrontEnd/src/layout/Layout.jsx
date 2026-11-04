// Shell de la app autenticada: header fijo + sidemenu fijo + contenido de la
// ruta activa. Reemplaza los <div id="header">/<div id="sidemenu">/<div
// id="content"> que OldFrontEnd/Js/Servicios.js rellenaba a mano — aquí
// <Outlet/> de react-router hace ese trabajo. Los ids se conservan para que
// estilos/global.css (posicionamiento fijo, anchos, colores) aplique sin
// cambios.
import { Outlet } from 'react-router-dom';
import Header from './Header.jsx';
import Sidemenu from './Sidemenu.jsx';
import Toast from '../componentes/Toast.jsx';
import Cargando from '../componentes/Cargando.jsx';
import Confirmacion from '../componentes/Confirmacion.jsx';

export default function Layout() {
    return (
        <>
            <div id="header">
                <Header />
            </div>
            <div id="sidemenu">
                <Sidemenu />
            </div>
            <div id="content">
                <Outlet />
            </div>

            {/* UI global (toasts, overlay de carga, confirmaciones): se monta
                una sola vez aquí; cualquier módulo la dispara de forma
                imperativa (ver componentes/Toast.jsx, Cargando.jsx,
                Confirmacion.jsx). */}
            <Toast />
            <Cargando />
            <Confirmacion />
        </>
    );
}
