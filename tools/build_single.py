#!/usr/bin/env python3
"""Packs the site into one file, cold-iron.html, that opens with a double-click.

Run from anywhere:  python3 tools/build_single.py
"""
import base64
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Order matters: a file must come after the files it imports from. main.js is last.
ORDER = ["data", "util", "shared", "palettes", "stage", "wind", "letters", "iron", "world",
         "weather", "cloth", "harp", "grains", "drum", "audio", "type", "scroll", "main"]


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def banner(path):
    return f"/* {'=' * 20} {path} {'=' * 20} */\n"


def unmodule(source):
    """Turns one ES module into plain code, and returns it with the names it exported."""
    names = re.findall(r"^export (?:const|let|function|class) (\w+)", source, re.M)
    source = re.sub(r"^export ", "", source, flags=re.M)
    source = re.sub(r"^import \* as T from '\.\./lib/three\.js';\n", "const T = THREE_LIB;\n", source, flags=re.M)
    source = re.sub(r"^import (\{[^}]*\}) from '\./(\w+)\.js';", r"const \1 = M_\2;", source, flags=re.M)
    assert not re.search(r"^import ", source, re.M), "an import line this script does not understand"
    return source, names


def wrap(name, source):
    body, names = unmodule(source)
    return f"{banner(f'js/{name}.js')}const M_{name} = (() => {{\n{body}\nreturn {{ {', '.join(names)} }};\n}})();\n"


def app_code():
    parts = []
    for name in ORDER:
        source = read(f"js/{name}.js")
        if name == "grains":
            parts.append(f"{banner('js/grains.js is further down, in its own <script>')}const M_grains = GRAINS_LIB;\n")
        elif name == "drum":
            old = "new Worker(new URL('./grains.js', import.meta.url), { type: 'module' })"
            assert old in source, "drum.js no longer starts its worker the way this script expects"
            new = ("new Worker(URL.createObjectURL(new Blob([document.getElementById('grains-code')"
                   ".textContent], { type: 'text/javascript' })))")
            parts.append(wrap(name, source.replace(old, new)))
        elif name == "main":
            parts.append(banner("js/main.js") + unmodule(source)[0])
        else:
            parts.append(wrap(name, source))
    return "\n".join(parts)


def grains_code():
    """The sand runs on a second thread, which needs its own copy of the code."""
    util, _ = unmodule(read("js/util.js"))
    grains, names = unmodule(read("js/grains.js"))
    grains = grains.replace("const { rng, TAU } = M_util;\n", "")
    return f"var GRAINS_LIB = (() => {{\n{util}\n{grains}\nreturn {{ {', '.join(names)} }};\n}})();\n"


def three_code():
    source = read("lib/three.js")
    found = re.search(r"export\s*\{([^}]*)\};?", source)
    assert found, "could not find the export list in lib/three.js"
    pairs = [item.strip().split(" as ") for item in found.group(1).split(",") if item.strip()]
    table = ",".join(f"{p[-1]}:{p[0]}" for p in pairs)
    return ("var THREE_LIB=(()=>{\n" + source[:found.start()] + f"return{{{table}}};" +
            source[found.end():] + "\n})();\n")


def build():
    css = read("css/site.css")
    faces = re.findall(r"@font-face\s*\{[^}]*\}", css)
    css = re.sub(r"@font-face\s*\{[^}]*\}\s*", "", css)

    def embed(match):
        data = base64.b64encode((ROOT / "fonts" / match.group(1)).read_bytes()).decode()
        return f"url(data:font/woff2;base64,{data})"

    fonts = re.sub(r"url\(\.\./fonts/([^)]+)\)", embed, "\n".join(faces))

    page = read("index.html")
    page = re.sub(r'<link rel="preload"[^>]*>\n', "", page)
    guide = """<!--
COLD IRON in one file. Double-click to open it. To edit, open it in any code editor and search for:
  <style>            colours and layout of the text
  <main>             the words on the page
  js/data.js         regions, classes, death causes, timeline, endings
  js/palettes.js     light, fog, grass and weather for every place
  js/letters.js      the blade alphabet used for the big titles
  js/iron.js         the blades and the ring: shape, shine and physics
  js/main.js         scroll, camera, mouse, and how it all fits together
The three.js library and the fonts are at the very bottom. Leave those alone.
-->
"""
    page, placed = re.subn(r'(<meta charset="utf-8">\n)', lambda m: m.group(1) + guide, page, count=1, flags=re.I)
    assert placed, "index.html has no <meta charset> line to put the guide under"
    assert "COLD IRON in one file" in page

    script_tag = '<script type="module" src="js/main.js"></script>'
    link_tag = '<link rel="stylesheet" href="css/site.css">'
    assert script_tag in page and link_tag in page
    code, grains, three = app_code(), grains_code(), three_code()
    for text in (code, grains, three):
        assert "</script" not in text.lower(), "the code contains </script, which would cut the file short"
    page = page.replace(link_tag, f"<style>\n{css}\n</style>")
    tail = (f'<script type="module">\n{code}\n</script>\n'
            f"<!-- the sand (js/grains.js) -->\n<script id=\"grains-code\">\n{grains}\n</script>\n"
            f"<!-- three.js (MIT licence) -->\n<script>\n{three}</script>\n"
            f"<!-- fonts: Grenze and Grenze Gotisch (SIL Open Font Licence) -->\n<style>\n{fonts}\n</style>")
    page = page.replace(script_tag, tail)
    (ROOT / "cold-iron.html").write_text(page, encoding="utf-8")
    print(f"wrote cold-iron.html ({len(page) // 1024} KB, {page.count(chr(10))} lines)")


if __name__ == "__main__":
    build()
