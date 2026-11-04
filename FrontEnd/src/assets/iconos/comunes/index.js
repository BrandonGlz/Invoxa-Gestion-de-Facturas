// Íconos compartidos entre módulos (idénticos byte a byte en el frontend viejo,
// verificado con md5sum antes de deduplicar). Un solo archivo por ícono,
// reexportado aquí para que cada módulo importe desde una sola ruta.
import agregar from './agregar.png';
import busqueda from './busqueda.png';
import configuracion from './configuracion.png';
import descargar from './descargar.png';
import deshabilitado from './deshabilitado.png';
import dineroInvertido from './dinero-invertido.png';
import editar from './editar.png';
import habilitado from './habilitado.png';
import totalFacturas from './total-facturas.png';
import totalProveedores from './total-proveedores.png';

export const iconoAgregar = agregar;
export const iconoBusqueda = busqueda;
export const iconoConfiguracion = configuracion;
export const iconoDescargar = descargar;
export const iconoDeshabilitado = deshabilitado;
export const iconoDineroInvertido = dineroInvertido;
export const iconoEditar = editar;
export const iconoHabilitado = habilitado;
export const iconoTotalFacturas = totalFacturas;
export const iconoTotalProveedores = totalProveedores;
