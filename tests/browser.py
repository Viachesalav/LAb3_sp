"""Optional smoke test: pip install playwright; python -m playwright install chromium"""
import json
import os
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pl:
    b = pl.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
    page = b.new_page(viewport={"width": 1366, "height": 768}, offline=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(Path("dist/MiniC.html").resolve().as_uri())
    page.set_default_timeout(3500)
    loc = page.locator
    assert loc("#output").inner_text() == "14"
    assert loc("#graph [data-id]").count() == 15
    loc('[aria-label^="Binary *"]').click()
    assert "Рядок 4" in loc("#info").inner_text()
    assert loc("#gutter .here").inner_text() == "4"
    initial = loc("#graph").get_attribute("transform")
    loc("#plus").click()
    assert loc("#graph").get_attribute("transform") != initial
    loc("#fit").click()
    assert loc("#graph").get_attribute("transform") == initial

    def download(name):
        with page.expect_download() as waiting:
            loc("#export").click()
        item = waiting.value
        assert item.suggested_filename == name
        return item.path().read_text(encoding="utf8")

    assert json.loads(download("ast.json"))["kind"] == "Program"
    loc('[data-tab="tokens"]').click()
    assert loc("#tokens tbody tr").count() == 27
    assert len(json.loads(download("tokens.json"))) == 27
    loc('[data-tab="trace"]').click()
    table = loc("#actions").inner_text()
    assert "expr → expr '*' expr" in table and "Accept" in table
    assert table.index("Reduce 59") < table.index("Reduce 57")
    print("\n".join(line for line in table.splitlines() if "Reduce 59" in line or "Reduce 57" in line))
    loc("#raw").click()
    assert "Starting parse" in loc("#rawlog").inner_text()
    assert "Reducing stack" in download("bison-trace.txt")
    loc('[data-tab="python"]').click()
    py = download("main.py")
    assert subprocess.check_output(["python3", "-c", py], text=True) == "14\n"
    loc("#code").fill(loc("#code").input_value().replace("2 + 3 * 4", "(2 + 3) * 4"))
    assert loc("#export").is_disabled()
    page.keyboard.press("Control+Enter")
    assert loc("#output").inner_text() == "20"
    loc("#reset").click()
    for i, expected in enumerate(["14", "120", "30", "6", "2", "unexpected", "не оголошено", "нуль"]):
        page.select_option("#examples", index=i)
        assert expected in loc("#output").inner_text(), (i, loc("#output").inner_text())
    loc("#file").set_input_files("examples/01_priority.c")
    page.wait_for_function("document.getElementById('output').textContent==='14'")
    for w in [390, 768, 1024, 1366]:
        page.set_viewport_size({"width": w, "height": 820})
        page.wait_for_timeout(80)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("""() => {
            const a = document.getElementById('canvas').getBoundingClientRect();
            const b = document.getElementById('graph').getBoundingClientRect();
            return a.left <= b.left && a.top <= b.top && a.right >= b.right && a.bottom >= b.bottom;
        }""")
    b.close()
    assert not errors, errors
    print("PASS: offline browser, 8 presets, 4 exports, editor, tabs, layout, file import")
