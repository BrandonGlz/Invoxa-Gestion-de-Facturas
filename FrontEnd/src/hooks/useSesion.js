// Atajo sobre el contexto de sesión: la mayoría de los componentes solo
// necesitan leer `sesion` (o alguna de sus acciones), sin importar el
// contexto directamente.
import { useSesionContexto } from '../contextos/SesionContexto.jsx';

export function useSesion() {
    return useSesionContexto();
}
