// Brasas animadas en la cabecera de cada cola. CANTIDAD y la velocidad "v" se pueden ajustar.
(() => {
  const CANTIDAD = 70;
  const azar = (a, b) => a + Math.random() * (b - a);
  const capas = [...document.querySelectorAll('.cabeza')].map(caja => {
    const lienzo = document.createElement('canvas');
    lienzo.setAttribute('aria-hidden', 'true');
    caja.prepend(lienzo);
    const color = getComputedStyle(caja.closest('.modo')).getPropertyValue('--c').trim();
    const puntos = Array.from({ length: CANTIDAD }, () => ({
      x: Math.random(), y: Math.random(), r: azar(1, 3.5), v: azar(12, 45), fase: azar(0, 6.3)
    }));
    return { lienzo, color, puntos };
  });

  let antes = performance.now();
  function cuadro(ahora) {
    const dt = Math.min((ahora - antes) / 1000, 0.05);
    antes = ahora;
    for (const { lienzo, color, puntos } of capas) {
      const w = lienzo.clientWidth, h = lienzo.clientHeight;
      if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
      const c = lienzo.getContext('2d');
      c.clearRect(0, 0, w, h);
      c.fillStyle = c.shadowColor = color;
      c.shadowBlur = 10;
      for (const p of puntos) {
        p.y -= p.v * dt / (h || 1);
        if (p.y < 0) { p.y = 1; p.x = Math.random(); }
        // Más brillantes abajo, se apagan al subir y parpadean
        c.globalAlpha = p.y * (0.65 + 0.35 * Math.sin(ahora / 300 + p.fase));
        c.beginPath();
        c.arc(p.x * w + Math.sin(ahora / 900 + p.fase) * 8, p.y * h, p.r, 0, Math.PI * 2);
        c.fill();
      }
    }
    requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(cuadro);
})();
