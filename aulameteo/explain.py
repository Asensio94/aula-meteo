"""Generate a public weather lesson using the signed-in local Codex CLI."""
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

from PIL import Image

from . import config, detect
from .concepts import LINK_RE, load_cards

STORY_STEPS = [0, 24, 48, 72]
MAP_LAYERS = {"msl": "Presión en superficie", "z500": "Geopotencial 500 hPa", "t850": "Temperatura 850 hPa",
              "jet250": "Viento 250 hPa (chorro)", "precip": "Precipitación 12 h", "cape": "CAPE",
              "wind10": "Viento a 10 m (flechas)", "sat": "Satélite infrarrojo",
              "satwv": "Satélite vapor de agua", "satgeo": "Satélite color (de día)"}

SCHEMA = {
    "type": "object",
    "properties": {
        "titular": {"type": "string"},
        "entradilla": {"type": "string"},
        "europa": {"type": "string"},
        **{f["field"]: {"type": "string"} for f in config.FOCI},  # one section per focus region
        "leccion": {"type": "object",
                    "properties": {"concepto": {"type": "string"}, "texto": {"type": "string"}},
                    "required": ["concepto", "texto"]},
        "conceptos": {"type": "array", "items": {"type": "string"}},
        "preguntas": {"type": "array", "items": {
            "type": "object",
            "properties": {"concepto": {"type": "string"}, "pregunta": {"type": "string"},
                           "opciones": {"type": "array", "items": {"type": "string"}},
                           "correcta": {"type": "integer"}, "explicacion": {"type": "string"}},
            "required": ["concepto", "pregunta", "opciones", "correcta", "explicacion"]}},
    },
    "required": ["titular", "entradilla", "europa", *(f["field"] for f in config.FOCI),
                 "leccion", "conceptos", "preguntas"],
}


def _strict(schema):
    if schema["type"] == "object":
        schema["additionalProperties"] = False
        for child in schema["properties"].values():
            _strict(child)
    elif schema["type"] == "array":
        _strict(schema["items"])


_strict(SCHEMA)


def _codex_exe():
    found = shutil.which("codex.exe") or shutil.which("codex")
    if found:
        return found
    if os.name == "nt":
        # Desktop updates change the package directory. Resolve it for the signed-in user.
        path = subprocess.check_output(
            ["powershell.exe", "-NoProfile", "-Command",
             "(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation"],
            text=True, timeout=30).strip()
        exe = Path(path) / "app" / "resources" / "codex.exe"
        if path and exe.is_file():
            return str(exe)
    raise RuntimeError("Codex no disponible. Comprueba codex login status.")


def _environment():
    # Keep the user's existing ChatGPT sign-in, never supply provider keys.
    return {k: v for k, v in os.environ.items()
            if not k.upper().startswith(("OPENAI_", "ANTHROPIC_", "CLAUDE_", "GITHUB_", "GH_", "CODEX_"))}


def _validate(out, slugs):
    if not isinstance(out, dict) or set(out) != set(SCHEMA["required"]):
        raise ValueError("Incomplete lesson")
    if out["leccion"]["concepto"] not in slugs or len(out["preguntas"]) != 3:
        raise ValueError("Invalid lesson concept or quiz length")
    texts = [out[k] for k in ("titular", "entradilla", "europa", *(f["field"] for f in config.FOCI))]
    texts.append(out["leccion"]["texto"])
    for q in out["preguntas"]:
        options = q["opciones"]
        if (q["concepto"] not in slugs or not 3 <= len(options) <= 4 or len(set(options)) != len(options)
                or type(q["correcta"]) is not int or not 0 <= q["correcta"] < len(options)):
            raise ValueError("Invalid quiz answers")
        texts.extend([q["pregunta"], q["explicacion"], *options])
    if not any(q["concepto"] == out["leccion"]["concepto"] for q in out["preguntas"]):
        raise ValueError("Quiz does not practice the lesson")
    for text in texts:
        if not text.strip() or "<" in text or re.search(r"\]\((?!#ver:)|https?://|javascript:|^\s*\[.+?\]:", text, re.I | re.M):
            raise ValueError("Empty or unsafe lesson text")
        if any(m[1] not in slugs for m in LINK_RE.finditer(text)):
            raise ValueError("Unknown concept in lesson")
    if not set(out["conceptos"]) <= slugs:
        raise ValueError("Unknown concepts")


def facts(day, run, detections, dwd, sat, recent_lessons):
    cards = load_cards()
    return {
        "fecha_del_dia": day.isoformat(),
        "pasada_modelo": f"{run:%Y-%m-%d %H} UTC (ECMWF IFS 0,25°)",
        "regiones_foco": [{"clave": f["key"], "campo_de_salida": f["field"], "nombre": f["name"],
                           **({"detalle": f["detail"]["name"]} if "detail" in f else {})}
                          for f in config.FOCI],
        "pasos": [{"paso_h": d["step_h"],
                   "valido_utc": f"{run + dt.timedelta(hours=d['step_h']):%Y-%m-%d %H:%M}",
                   "sistemas": d["features"], "foco": detect.foci(d)}
                  for d in detections if d["step_h"] in STORY_STEPS],
        # the focus summaries are small, so they go in every 12 h step: rain often peaks between story steps
        "foco_cada_12h": [{"paso_h": d["step_h"],
                           "valido_utc": f"{run + dt.timedelta(hours=d['step_h']):%Y-%m-%d %H:%M}",
                           **detect.foci(d)} for d in detections],
        "analisis_dwd_valido_utc": f"{dwd['valid']:%Y-%m-%d %H:%M}" if dwd else None,
        "satelite_valido_utc": f"{sat['valid']:%Y-%m-%d %H:%M}" if sat else None,
        "conceptos": [{"slug": c["slug"], "titulo": c["title"], "resumen": c["short"]} for c in cards],
        "capas": [{"id": k, "nombre": v} for k, v in MAP_LAYERS.items()],
        "lecciones_recientes": recent_lessons,
    }


def explain(day, run, detections, chart_paths, dwd, sat, recent_lessons) -> dict:
    exe, env = _codex_exe(), _environment()
    with tempfile.TemporaryDirectory(prefix="aula-meteo-") as tmp:
        wd = Path(tmp)
        status = subprocess.run([exe, "login", "status"], cwd=wd, env=env, capture_output=True,
                                text=True, encoding="utf-8", timeout=30)
        if status.returncode or "Logged in using ChatGPT" not in status.stdout + status.stderr:
            raise RuntimeError("Inicia sesión con ChatGPT. Comprueba codex login status.")
        inputs = facts(day, run, detections, dwd, sat, recent_lessons)
        images = dict((p.name, p) for p in chart_paths.values())
        if dwd:
            chart = wd / "analisis_dwd.jpg"
            with Image.open(dwd["path"]) as original:
                img = original.convert("RGB")
                img.thumbnail((1800, 1800))
                img.save(chart, quality=85)
            images[chart.name] = chart
        if sat:
            images["satelite.png"] = sat["path"]
        schema, result = wd / "schema.json", wd / "lesson.json"
        schema.write_text(json.dumps(SCHEMA), encoding="utf-8")
        cmd = [exe, "exec", "--ignore-user-config", "--ephemeral", "--skip-git-repo-check",
               "--sandbox", "read-only", "--output-schema", str(schema), "-o", str(result)]
        for path in images.values():
            cmd.extend(["--image", str(Path(path).resolve())])
        prompt = ((config.PROMPTS / "system.md").read_text("utf-8")
                  + "\nImágenes adjuntas en orden: " + ", ".join(images)
                  + "\nhechos.json:\n" + json.dumps(inputs, ensure_ascii=False))
        start = time.monotonic()
        proc = subprocess.run([*cmd, "-"], input=prompt, cwd=wd, env=env, capture_output=True,
                              text=True, encoding="utf-8", errors="replace", timeout=900)
        if proc.returncode or not result.is_file():
            raise RuntimeError(f"Codex exec failed ({proc.returncode}). Comprueba codex login status y la cuota.")
        out = json.loads(result.read_text("utf-8"))
        _validate(out, {c["slug"] for c in inputs["conceptos"]})
        out["_meta"] = {"provider": "Codex", "duration_s": round(time.monotonic() - start)}
        return out
