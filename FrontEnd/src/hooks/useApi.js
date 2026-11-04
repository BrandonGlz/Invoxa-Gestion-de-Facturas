// Hook delgado sobre servicios/api.js: da cargando/error/datos alrededor de
// una llamada a la API, para no repetir el mismo try/catch/setState en cada
// página (patrón que en el frontend viejo se repetía función por función
// dentro de cada Methods/<feature>.js).
//
// No reemplaza a servicios/api.js (que sigue siendo la única fuente de
// verdad de cómo se arma cada petición) — solo envuelve su ejecución con
// estado de React. Las páginas de los módulos (fases 5-8) son las que más lo
// van a usar para listar/crear/actualizar.
import { useCallback, useState } from 'react';
import { mostrarToast } from '../componentes/Toast.jsx';

export function useApi() {
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState(null);

    // `funcionPeticion` es una llamada ya armada a obtener/enviar/parchar de
    // servicios/api.js, ej. () => obtener(Endpoints.facturas).
    const ejecutar = useCallback(async (funcionPeticion, { mostrarErrorComoToast = true } = {}) => {
        setCargando(true);
        setError(null);
        try {
            const resultado = await funcionPeticion();
            return resultado;
        } catch (err) {
            setError(err);
            if (mostrarErrorComoToast) {
                mostrarToast(err.message || 'Ocurrió un error. Intenta de nuevo.', 'error');
            }
            throw err;
        } finally {
            setCargando(false);
        }
    }, []);

    return { cargando, error, ejecutar };
}
