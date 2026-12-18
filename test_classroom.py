"""Offline checks for generated classroom pages and app assets."""
import datetime as dt
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

from aulameteo import config, site


class ClassroomTest(unittest.TestCase):
    def test_issue_without_chart_or_quiz(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(config, "SITE", Path(tmp)):
            site.write_assets({})
            folder = Path(tmp)
            manifest = json.loads((folder / "app.webmanifest").read_text("utf-8"))
            self.assertEqual(manifest["scope"], "./")
            for icon in manifest["icons"]:
                with Image.open(folder / icon["src"]) as image:
                    self.assertEqual("%dx%d" % image.size, icon["sizes"])
            for name in ("sw.js", "assets/classroom.js", "assets/maplibre-gl.js"):
                self.assertTrue((folder / name).is_file())
            text = dict(europa="Análisis", titular="Titular", entradilla="Resumen",
                        leccion={"concepto": "vaguada", "texto": "Ejemplo"})
            run = dt.datetime(2026, 12, 18, tzinfo=dt.timezone.utc)
            site._page_day(run.date(), run, [{"step_h": 0, "features": [], "focus": {}}],
                           {}, text, None, run, run, {}, [run.date()])
            page = (folder / "days/2026-12-18/index.html").read_text("utf-8")
            self.assertIn('href="../../app.webmanifest"', page)
            self.assertIn('data-generated="2026-12-18T00:00Z"', page)
            self.assertNotIn('href="#carta"', page)
            self.assertNotIn('href="#quiz"', page)
            self.assertIn('id="mapa"', page)
            self.assertLess(page.index('class="headline"'), page.index('id="practica"'))
            self.assertIn('class="layer-picker"', page)
            self.assertNotIn('href="#practica"', page)
            self.assertIn('id="leccion"', page)
            site._page_archive([])
            archive = (folder / "archivo.html").read_text("utf-8")
            self.assertIn('href="app.webmanifest"', archive)
            self.assertIn('id="search"', archive)
