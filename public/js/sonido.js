// Audio del video de fondo. El navegador solo permite sonido después de un clic.
(() => {
  const video = document.querySelector('.fondo'), boton = document.getElementById('sonido'), barra = document.getElementById('volumen');
  const pintar = () => {
    const activo = !video.muted && video.volume > 0;
    boton.textContent = activo ? '🔊 Silenciar' : '🔇 Activar audio';
    boton.setAttribute('aria-pressed', activo);
  };
  video.volume = barra.value / 100;
  boton.onclick = () => {
    const activar = video.muted || video.volume === 0;
    if (activar && Number(barra.value) === 0) barra.value = 40;
    video.volume = barra.value / 100;
    video.muted = !activar;
    video.play().catch(() => {});
    pintar();
  };
  barra.oninput = () => {
    video.volume = barra.value / 100;
    video.muted = video.volume === 0;
    pintar();
  };
})();
