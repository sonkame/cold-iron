# Cold Iron

An unofficial Elden Ring tribute. Plain HTML, CSS and JavaScript modules; there is no build step.

## Run it

Opening index.html by double-click will not work, because browsers block JavaScript modules from file:// pages. Use a small local server:

- VS Code: install the "Live Server" extension, open this folder, right-click index.html, choose "Open with Live Server".
- Terminal: `python3 -m http.server 8000`, then open http://localhost:8000

## Where things are

- index.html, css/site.css: the words and layout
- js/data.js: region text, class stats, death causes, timeline, endings
- js/palettes.js: light, fog, grass and weather for every place
- js/main.js: ties scroll, camera, input and physics together
- js/iron.js, cloth.js, harp.js, grains.js, wind.js: the physics
- js/letters.js: the blade alphabet

Press the backtick key on the page for a frame rate readout.

This is a fan project. It is not affiliated with or endorsed by FromSoftware or Bandai Namco. The fonts (Grenze, Grenze Gotisch) and three.js keep their own licences, which sit beside them in fonts/ and lib/.
