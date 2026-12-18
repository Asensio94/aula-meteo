"""Contract tests for the subscription-based generation path."""
import os
import unittest
from unittest.mock import patch

from aulameteo import explain


class TutorTest(unittest.TestCase):
    def lesson(self):
        q = dict(concepto="jet", pregunta="What?", opciones=["A","B","C"],
                 correcta=1, explicacion="Because")
        result = dict.fromkeys(explain.SCHEMA["required"], "text")
        result.update(leccion=dict(concepto="jet", texto="Read"), conceptos=["jet"],
                      preguntas=[q.copy() for _ in range(3)])
        return result

    def test_no_provider_keys(self):
        with patch.dict(os.environ, {"CODEX_API_KEY":"x", "OPENAI_API_KEY":"x",
                                     "CLAUDE_CODE_OAUTH_TOKEN":"x", "GH_TOKEN":"x", "PATH":"ok"}, clear=True):
            self.assertEqual(explain._environment(), {"PATH":"ok"})

    def test_refuse_api_auth(self):
        with patch.object(explain, "_codex_exe", return_value="codex"), patch.object(explain.subprocess, "run") as run:
            run.return_value.returncode = 0
            run.return_value.stdout = "Logged in using an API key"
            run.return_value.stderr = ""
            with self.assertRaisesRegex(RuntimeError, "codex login status"):
                explain.explain(None,None,None,None,None,None,None)
            run.assert_called_once()

    def test_reject_broken_questions(self):
        explain._validate(self.lesson(), {"jet"})
        for key, bad in [("concepto","absent"),("correcta",3),("correcta",False),
                         ("explicacion","<script>"), ("opciones",["A","A","B"])]:
            with self.subTest(key=key):
                lesson = self.lesson()
                lesson["preguntas"][0][key] = bad
                with self.assertRaises(ValueError):
                    explain._validate(lesson, {"jet"})

    def test_strict_schema(self):
        def check(schema):
            if schema["type"] == "object":
                self.assertFalse(schema["additionalProperties"])
                self.assertEqual(set(schema["required"]), set(schema["properties"]))
                for sub in schema["properties"].values():
                    check(sub)
            elif schema["type"] == "array":
                check(schema["items"])
        check(explain.SCHEMA)
