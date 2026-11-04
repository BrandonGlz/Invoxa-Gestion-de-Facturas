// Zona de arrastrar-y-soltar reutilizada por ModalCargarFactura y el paso 1
// de ModalComprobante (mismo markup/comportamiento que .invoxa-dropzone en
// el original: click abre el selector de archivos, drag&drop también
// dispara la misma callback). Puramente presentacional: quien la usa decide
// qué hacer con los archivos.
import { useRef, useState } from 'react';

export default function Dropzone({ icono, texto, accept, multiple = false, onArchivos }) {
    const inputRef = useRef(null);
    const [activo, setActivo] = useState(false);

    function manejarArchivos(lista) {
        if (lista && lista.length > 0) onArchivos(lista);
    }

    return (
        <div
            className={`invoxa-dropzone${activo ? ' invoxa-dropzone-activo' : ''}`}
            onClick={() => inputRef.current?.click()}
            onDragEnter={(e) => { e.preventDefault(); setActivo(true); }}
            onDragOver={(e) => { e.preventDefault(); setActivo(true); }}
            onDragLeave={(e) => { e.preventDefault(); setActivo(false); }}
            onDrop={(e) => {
                e.preventDefault();
                setActivo(false);
                manejarArchivos(e.dataTransfer.files);
            }}
        >
            <input
                ref={inputRef}
                type="file"
                accept={accept}
                multiple={multiple}
                hidden
                onChange={(e) => {
                    manejarArchivos(e.target.files);
                    // Limpia el input para poder volver a seleccionar el mismo archivo.
                    e.target.value = '';
                }}
            />
            <img src={icono} className="invoxa-dropzone-icono" alt="Cargar archivo" />
            <p className="invoxa-dropzone-texto">{texto}</p>
        </div>
    );
}
