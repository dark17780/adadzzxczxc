// Pantalla 1. Sin servidor (hosting estático) la web pasa a modo demostración.
(async () => {
  const boton = document.getElementById('login'), aviso = document.getElementById('aviso');
  if (location.search.includes('error')) aviso.textContent = 'No se pudo verificar el acceso con Steam. Inténtalo de nuevo.';
  try {
    const { user } = await (await fetch('api/me')).json();
    if (user) location.replace('panel.html');
  } catch {
    boton.href = 'panel.html';
    boton.textContent = 'Entrar en modo demostración';
    aviso.textContent = 'El inicio de sesión con Steam se activa al publicar la web con su servidor (ver README).';
  }
})();
