# WorldAnti
Matchmaking competitivo para Left 4 Dead 2 (proyecto universitario).

## Estructura
- `server.js`: servidor e inicio de sesión con Steam
- `public/index.html`: pantalla 1 (presentación y acceso)
- `public/panel.html`: pantalla 2 (cola, perfil, clasificación)
- `public/css/`, `public/js/`: estilos y lógica

## Video de fondo
Copia tu video en `public/video/` con el nombre `fondo.mp4` (MP4 H.264, con audio si quieres sonido, 10 a 20 s, menos de 10 MB).

## Probar en tu PC
Instala Node.js 18 o superior y ejecuta `npm start`. Abre http://localhost:3000

## Publicar con inicio de sesión real (ejemplo: Render)
1. Sube esta carpeta a un repositorio de GitHub.
2. En Render crea un "Web Service" desde ese repositorio. Build: `npm install`. Start: `npm start`.
3. En "Environment" agrega `STEAM_API_KEY`, `SESSION_SECRET` y `BASE_URL` (ver `.env.example`).

Sin `STEAM_API_KEY` el acceso funciona, pero no se muestran nombre ni foto.
Las horas de L4D2 solo aparecen si los detalles de juego del perfil son públicos.

## Hosting estático (Netlify, GitHub Pages)
Sube solo el contenido de `public/`. Funcionará en modo demostración, sin Steam.

## Qué es simulado

## Servidor de juego, MMR y partidas
Ver `gameserver/LEEME.txt`. Variables nuevas en `.env.example`.

- Al llenarse una cola se crea una partida: los jugadores tienen 20 s para aceptar, luego ven el botón **Conectar**.
- Los plugins detect y rank envían la partida y el marcador a `/game/...`. Con el resultado final se calcula el MMR (tipo Elo).
- Jugadores, MMR y partidas se guardan en `data/db.json`. En el plan gratis de Render ese archivo se pierde al dormirse o reiniciar; para que dure, aloja la web en el mismo equipo que el servidor de juego.
- Los administradores (`ADMIN_STEAMIDS`) ven un panel para cancelar una partida o cargar un resultado de prueba.
# WorldAnti
