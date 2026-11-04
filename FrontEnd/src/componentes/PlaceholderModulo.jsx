// Placeholder mínimo para los módulos que todavía no se migraron a React
// (fases 5-8 del plan). Cada página de paginas/<modulo>/ lo usa mientras no
// tiene implementación propia, para que la ruta exista y sea navegable desde
// ya (sidemenu, header, RutaProtegida) sin repetir el mismo markup ocho veces.
export default function PlaceholderModulo({ nombre }) {
    return (
        <div className="invoxa-card">
            <h2 className="invoxa-form-titulo">Módulo de {nombre}</h2>
            <p>Este módulo todavía no se migró a React — pendiente de una fase posterior.</p>
        </div>
    );
}
