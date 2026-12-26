# Cold Iron

An unofficial Elden Ring tribute. Plain HTML, CSS and JavaScript modules; there is no build step.

## One file

`cold-iron.html` is the whole site in a single file. Download it and double-click to open it, or edit it in any code editor. The comment at the top says where things are.

It is built from the separate files in this folder. If you edit the separate files, rebuild it with `python3 tools/build_single.py`. Building replaces `cold-iron.html`, so changes made directly in it are lost unless you copy them into the separate files too.

## Run it

Opening `index.html` by double-click will not work, because browsers block JavaScript modules from file:// pages. Use a small local server:

- VS Code: install the "Live Server" extension, open this folder, right-click index.html, choose "Open with Live Server".
- Terminal: `python3 -m http.server 8000`, then open http://localhost:8000

## Where things are

- index.html, css/site.css: the words and layout
- js/data.js: region text, class stats, death causes, timeline, endings
- js/palettes.js: light, fog, grass and weather for every place
- js/main.js: ties scroll, camera, input and physics together
- js/iron.js, cloth.js, harp.js, grains.js, wind.js: the physics
- js/letters.js: the blade alphabet
- CLAUDE.md: detailed notes for picking the work up again, including which value changes what
- tools/: the script that builds the single file, and one that checks the site in Chrome

Press the backtick key on the page for a frame rate readout.

This is a fan project. It is not affiliated with or endorsed by FromSoftware or Bandai Namco. The fonts (Grenze, Grenze Gotisch) and three.js keep their own licences, which sit beside them in fonts/ and lib/.
