"""Build a single file that also works offline via file://."""
import base64
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
web = root / "web"
def read(p):
    return p.read_text(encoding="utf-8")

files = sorted((root / "examples").glob("*.c"))
examples = {p.name: read(p).rstrip() for p in files}
# Map real Bison rule numbers to readable grammar productions.
rules = {}
for line in read(root / "build/parser.output").split("Terminals, with rules")[0].splitlines():
    match = re.match(r"^\s*(\d+)\s+(\S+:|\|)\s+(.+)$", line)
    if match:
        num, head, body = match.groups()
        if head != "|":
            lhs = head[:-1]
        rules[num] = lhs + " → " + ("ε" if body in ("*", "%empty") else body)
scripts = ["bridge", "semantic", "interpreter", "python", "tree", "app"]
logic = "\n\n".join(read(web / (s + ".js")) for s in scripts)
wasm = base64.b64encode((root / "build/minic.wasm").read_bytes()).decode()
page = (read(web / "index.html")
        .replace("/*CSS*/", read(web / "style.css"))
        .replace("WASM_BASE64", wasm)
        .replace("/*SAMPLES*/", json.dumps(examples, ensure_ascii=False).replace("<", "\\u003c"))
        .replace("/*GRAMMAR*/", json.dumps(rules, ensure_ascii=False))
        .replace("/*LOGIC*/", logic))
(root / "dist").mkdir(exist_ok=True)
(root / "dist/MiniC.html").write_text(page, encoding="utf-8")
print("dist/MiniC.html", len(page.encode()), "bytes")
