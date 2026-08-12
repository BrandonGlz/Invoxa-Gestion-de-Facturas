const procesarAutenticacion = async (usuario, password) => {
    try {
        const endpoint = 'http://localhost:8000/api/login/';  // ojo con la diagonal al final
        const contenedorError = document.getElementById('div-error-login');
        
        if (contenedorError) {
            contenedorError.textContent = '';
        }

        const peticion = await fetch(endpoint, {
            method: 'POST',
            // Necesario para que el navegador acepte y guarde la cookie de sesión
            // que emite el backend al autenticar.
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ nombre: usuario, contraseña: password })
        });

        if (!peticion.ok) throw new Error("Fallo en la comunicación con el servidor de autenticación");

        const respuesta = await peticion.json();

        // El service devuelve [{ num, usuario, nombre_pila, prim_apell, seg_apell, correo, rol }] si es válido, [] si no
        if (respuesta.length > 0 && respuesta[0].num) {
            sessionStorage.setItem('invoxa_session', JSON.stringify(respuesta[0]));

            const parametros = new URLSearchParams(window.location.search);
            const next = parametros.get('next');
            // Solo se acepta un "next" que sea una ruta relativa dentro del mismo
            // origen (empieza con "/", nunca "//" ni un esquema tipo "http:") —
            // evita que alguien arme un link de login con
            // next=https://sitio-malicioso.com y redirija ahí tras un login
            // legítimo (open redirect). Sin "next" en la URL (el caso normal),
            // se va al dashboard igual que siempre.
            const destinoSeguro = next && next.startsWith('/') && !next.startsWith('//')
                ? next
                : '/Invoxa/FrontEnd/index.html';

            window.location.replace(destinoSeguro);
        } else {
            if (contenedorError) {
                contenedorError.textContent = "Acceso denegado: Credenciales inválidas o usuario inactivo.";
            }
        }

    } catch (error) {
        const contenedorError = document.getElementById('div-error-login');
        if (contenedorError) {
            contenedorError.textContent = "Ocurrió un error al procesar la solicitud de acceso.";
        }
    }
};

document.addEventListener("DOMContentLoaded", () => {
    const loginForm = document.getElementById('frm-login');

    if (loginForm) {
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();

            const usuario = document.getElementById('inp-usuario').value;
            const password = document.getElementById('inp-password').value;

            procesarAutenticacion(usuario, password);
        });
    }
});