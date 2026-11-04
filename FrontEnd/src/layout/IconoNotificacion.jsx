// Íconos de notificación, portados de los strings SVG de
// OldFrontEnd/Components/header/Methods/header.js (ICONOS_NOTIFICACION).
// En el original eran HTML crudo inyectado con innerHTML (seguro ahí porque
// es una constante local fija, sin datos externos); aquí se escriben como
// JSX directamente para no necesitar dangerouslySetInnerHTML en absoluto.
const PROPS_SVG = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
};

// XML_PEN y FACT_AUTO comparten el mismo ícono (sobre en un cuadro) en el
// original.
const SOBRE = (
    <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
    </>
);

const RUTAS_POR_TIPO = {
    XML_PEN: SOBRE,
    FACT_AUTO: SOBRE,
    VENCE_PRONTO: (
        <>
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
            <path d="M10.29 3.86l-8.18 14.18A1 1 0 0 0 3 19.5h18a1 1 0 0 0 .89-1.46L13.71 3.86a1 1 0 0 0-1.72 0Z" />
        </>
    ),
    VENCE: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3.5 2" />
        </>
    ),
    AUT: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l2.5 2.5L16 9.5" />
        </>
    ),
    REA: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="M9 9l6 6M15 9l-6 6" />
        </>
    ),
    PAG: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v7M9 11l3 3 3-3" />
        </>
    ),
    REPORTE: (
        <>
            <path d="M14 3v5h5" />
            <path d="M6 3h8l5 5v13H6z" />
        </>
    ),
    DESCARGA: (
        <>
            <path d="M12 3v12" />
            <path d="M7 10l5 5 5-5" />
            <path d="M5 21h14" />
        </>
    ),
};

export default function IconoNotificacion({ tipo }) {
    const rutas = RUTAS_POR_TIPO[tipo];
    if (!rutas) return null;
    return <svg {...PROPS_SVG}>{rutas}</svg>;
}
