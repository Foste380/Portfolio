export const config = {
    matcher: ['/Admin', '/Admin/:path*', '/admin', '/admin/:path*']
};

function safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
        diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
}

function unauthorized() {
    return new Response('Authentification requise', {
        status: 401,
        headers: {
            'WWW-Authenticate': 'Basic realm="Portfolio Admin", charset="UTF-8"'
        }
    });
}

export default function middleware(request) {
    const expectedUser = process.env.Admin_Name;
    const expectedPass = process.env.Admin_MotDePasse;

    if (!expectedUser || !expectedPass) {
        return new Response('Variables d’environnement Admin_Name / Admin_MotDePasse manquantes sur Vercel.', {
            status: 500
        });
    }

    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Basic ')) {
        return unauthorized();
    }

    try {
        const base64Credentials = authHeader.slice(6).trim();
        const decoded = atob(base64Credentials);
        const sepIndex = decoded.indexOf(':');
        if (sepIndex === -1) {
            return unauthorized();
        }

        const user = decoded.slice(0, sepIndex);
        const pass = decoded.slice(sepIndex + 1);

        if (!safeEqual(user, expectedUser) || !safeEqual(pass, expectedPass)) {
            return unauthorized();
        }
    } catch {
        return unauthorized();
    }

    return new Response(null, {
        headers: { 'x-middleware-next': '1' }
    });
}
