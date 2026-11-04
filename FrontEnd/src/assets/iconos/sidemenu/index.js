// Íconos del menú lateral, uno por módulo de navegación.
import dashboard from './dashboard.png';
import facturas from './facturas.png';
import historial from './historial.png';
import pendientes from './pendientes.png';
import proveedores from './proveedores.png';
import reportes from './reportes.png';
import usuarios from './usuarios.png';

export const iconoDashboard = dashboard;
export const iconoFacturas = facturas;
export const iconoHistorial = historial;
export const iconoPendientes = pendientes;
export const iconoProveedores = proveedores;
// Sin ícono propio de "sucursales": se reutiliza el de proveedores, igual que
// en el frontend viejo (ver sidemenu.html original).
export const iconoSucursales = proveedores;
export const iconoReportes = reportes;
export const iconoUsuarios = usuarios;
