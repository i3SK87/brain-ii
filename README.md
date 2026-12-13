# BRAIN II

Para apuntar las ideas que se te ocurren de repente y verlas ordenadas en una galaxia.

- **Ctrl+Alt+N**, estés donde estés: sale un cuadro, escribes la idea, **Ctrl+Enter** la guarda y **Esc** lo cierra sin guardar.
- Cada idea es un archivo `.md` en `%APPDATA%\BRAIN II\ideas`.
- **Clasificar** manda las ideas pendientes a Claude Code, todas a la vez, y este las agrupa en temas y subtemas. Usa la sesión de Claude Code que ya tengas iniciada en el equipo, sin API de pago. El modelo es Haiku; se cambia en `MODELO`, en `src/main/clasificar.ts`.
- En la galaxia:
  - Un clic en un tema te acerca a él.
  - Con el ratón encima de un tema, sus ideas se separan y van más despacio.
  - La rueda acerca y aleja; arrastrando, te mueves.
  - Los botones de la derecha (o **+**, **−** y **0**) acercan, alejan y encuadran.
  - **Ctrl+F** busca temas e ideas.
  - En la tarjeta de una idea, **← →** pasan por las demás de su tema.
- Arranca con Windows y vive en la bandeja.

## Desarrollo

```
npm install
npm run dev
npm test
npm run dist   # instalador en release/
```

Las versiones nuevas se publican como *releases* de este repositorio, y la app se actualiza sola desde ahí.

## Créditos

La calavera animada del centro es [Human skull - animation 02 bright](https://commons.wikimedia.org/wiki/File:Human_skull_-_animation_02_bright.gif), de Wikimedia Commons. Los datos de los polígonos son de BodyParts3D, © The Database Center for Life Science (DBCLS), y la animación es de Jahobr. Se publica con licencia [CC BY-SA 2.1 JP](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en). Aquí va recortada, reducida y en gris (`src/renderer/src/recursos/calavera.webp`), con la misma licencia.
