/** El arranque con el sistema en Linux, sin Electron: así se puede probar. */

/** El `.desktop` de arranque: el ejecutable entre comillas (puede llevar espacios) y la marca de la bandeja. */
export function escritorioDeArranque(ejecutable: string, marca: string): string {
  const ruta = ejecutable.replace(/(["`$\\])/g, '\\$1')
  return ['[Desktop Entry]', 'Type=Application', 'Name=BRAIN II', `Exec="${ruta}" ${marca}`, 'Icon=brain-ii', 'Terminal=false', 'X-GNOME-Autostart-enabled=true', ''].join('\n')
}
