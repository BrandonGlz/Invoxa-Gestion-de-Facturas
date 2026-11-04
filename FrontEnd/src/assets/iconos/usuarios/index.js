// Íconos propios de usuarios. agregar, busqueda, editar, habilitado y
// deshabilitado son compartidos: se importan desde iconos/comunes, no se
// duplican aquí.
import usuarios from './usuarios.png';
import usuariosActivos from './usuarios-activos.png';

export const iconoUsuarios = usuarios;
export const iconoUsuariosActivos = usuariosActivos;
export {
    iconoAgregar,
    iconoBusqueda,
    iconoEditar,
    iconoHabilitado,
    iconoDeshabilitado,
} from '../comunes/index.js';
