// Portado de la sección "Modal: cargar factura por archivo (XML/PDF)" de
// OldFrontEnd/Components/facturas/Methods/facturas.js. Solo procesa el
// primer archivo (igual que el backend, que ignora el resto); el input deja
// seleccionar ".xml,.pdf" y varios archivos porque así estaba en el original,
// aunque hoy el backend solo acepta XML (ver CargaFacturaXmlView).
import { enviar } from '../../servicios/api.js';
import { Endpoints } from '../../servicios/endpoints.js';
import { mostrarToast } from '../../componentes/Toast.jsx';
import Modal from '../../componentes/Modal.jsx';
import Dropzone from './Dropzone.jsx';
import { iconoCargarArchivo } from '@/assets/iconos/facturas/index.js';

export default function ModalCargarFactura({ abierto, onCerrar, onAbrirFormManual, onExito }) {
    async function manejarArchivosSeleccionados(archivos) {
        const archivo = archivos[0];

        const formData = new FormData();
        formData.append('archivo', archivo);
        // No se manda num_usuario: el backend lo toma siempre de la sesión
        // (request.session['num']), nunca del body — ver H3 en
        // facturas/views/carga_xml_facturas.py.

        try {
            const resultado = await enviar(Endpoints.facturasCargarXml, formData);

            let mensaje = resultado.mensaje || 'Factura cargada correctamente.';
            if (Array.isArray(resultado.advertencias) && resultado.advertencias.length > 0) {
                mensaje += '\n\nAdvertencias:\n- ' + resultado.advertencias.join('\n- ');
            }
            mostrarToast(mensaje, 'exito');

            onCerrar();
            onExito();
        } catch (error) {
            // 400: mensaje de validación del backend (proveedor no registrado,
            // no-XML, malformado, RFC receptor incorrecto). No se oculta el
            // mensaje: es lo que le dice al usuario por qué se rechazó.
            console.error('Error al cargar factura por XML:', error);
            mostrarToast('No se pudo cargar la factura: ' + error.message, 'error');
        }
    }

    return (
        <Modal abierto={abierto} onCerrar={onCerrar}>
            <button className="invoxa-modal-titulo-btn" type="button">Cargar archivo XML/PDF</button>

            <Dropzone
                icono={iconoCargarArchivo}
                texto="Arrastra y sube tus archivos"
                accept=".xml,.pdf"
                multiple
                onArchivos={manejarArchivosSeleccionados}
            />

            <button
                type="button"
                className="invoxa-btn invoxa-btn-secondary invoxa-btn-agregar-form"
                onClick={() => { onCerrar(); onAbrirFormManual(); }}
            >
                Agregar en form
            </button>
        </Modal>
    );
}
