import json
import re
import unittest
from html.parser import HTMLParser
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
EXTENSION = ROOT / "extension"


class ExtensionReferences(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.local_assets = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if "id" in values:
            self.ids.append(values["id"])
        for attribute in ("src", "href"):
            value = values.get(attribute, "")
            if value and not value.startswith(("#", "https://", "http://", "data:")):
                self.local_assets.append(value)


class ExtensionPackageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((EXTENSION / "manifest.json").read_text(encoding="utf-8"))
        cls.html = (EXTENSION / "sidepanel.html").read_text(encoding="utf-8")
        cls.javascript = {
            path.relative_to(EXTENSION).as_posix(): path.read_text(encoding="utf-8")
            for path in EXTENSION.rglob("*.js")
        }
        cls.parser = ExtensionReferences()
        cls.parser.feed(cls.html)

    def test_manifest_declares_a_minimal_mv3_side_panel(self):
        self.assertEqual(self.manifest["manifest_version"], 3)
        self.assertEqual(self.manifest["side_panel"]["default_path"], "sidepanel.html")
        self.assertEqual(
            set(self.manifest["permissions"]),
            {"activeTab", "sidePanel", "storage"},
        )
        self.assertEqual(
            set(self.manifest["host_permissions"]),
            {
                "https://codeforces.com/*",
                "https://www.codeforces.com/*",
                "https://ce.judge0.com/*",
            },
        )

    def test_manifest_and_html_local_assets_exist(self):
        referenced = [
            self.manifest["background"]["service_worker"],
            self.manifest["side_panel"]["default_path"],
            self.manifest["content_scripts"][0]["js"][0],
            *self.parser.local_assets,
        ]
        for asset in referenced:
            with self.subTest(asset=asset):
                self.assertTrue((EXTENSION / asset).is_file())

    def test_sidepanel_element_references_resolve(self):
        html_ids = set(self.parser.ids)
        self.assertEqual(len(html_ids), len(self.parser.ids), "HTML element IDs must be unique")
        source = self.javascript["sidepanel.js"]
        referenced_ids = set(re.findall(r'byId\(["\']([^"\']+)["\']\)', source))
        self.assertEqual(referenced_ids - html_ids, set())

    def test_local_module_imports_resolve(self):
        import_pattern = re.compile(r'from\s+["\'](\.[^"\']+)["\']')
        for relative_path, source in self.javascript.items():
            parent = (EXTENSION / relative_path).parent
            for imported in import_pattern.findall(source):
                resolved = (parent / imported).resolve()
                with self.subTest(source=relative_path, imported=imported):
                    self.assertTrue(resolved.is_file())

    def test_panel_does_not_load_remote_executable_scripts(self):
        self.assertNotRegex(self.html, r'<script\b[^>]*\bsrc=["\']https?://')
        self.assertIn('overflow-x: clip', (EXTENSION / "sidepanel.css").read_text(encoding="utf-8"))

    def test_problem_route_patterns_cover_supported_pages_and_reject_others(self):
        source = self.javascript["content.js"]
        literals = re.findall(r"path\.match\((/[^;\n]+/)\);", source)
        self.assertTrue(literals, "Expected route expressions in the Codeforces content script")
        patterns = [re.compile(literal[1:-1]) for literal in literals]
        supported = (
            "/problemset/problem/1/A",
            "/contest/1/problem/A",
            "/gym/100001/problem/A",
        )
        unsupported = ("/contest/1/submit", "/problemset/problems/1/A")
        for path in supported:
            with self.subTest(path=path):
                self.assertTrue(any(pattern.match(path) for pattern in patterns))
        for path in unsupported:
            with self.subTest(path=path):
                self.assertFalse(any(pattern.match(path) for pattern in patterns))


if __name__ == "__main__":
    unittest.main()