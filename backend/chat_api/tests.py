import json
import os
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings


class AskAwexenApiTests(SimpleTestCase):
    def test_health(self) -> None:
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["ok"])

    @patch.dict(os.environ, {"OPENROUTER_API_KEY": ""})
    def test_empty_knowledge_still_uses_ai_for_general_questions(self) -> None:
        response = self.client.post(
            "/api/ask-awexen",
            data=json.dumps({"question": "ما عاصمة فرنسا؟", "knowledge": []}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 503)

    @patch.dict(os.environ, {"OPENROUTER_API_KEY": ""})
    def test_missing_server_key_is_reported(self) -> None:
        response = self.client.post(
            "/api/ask-awexen",
            data=json.dumps({
                "question": "ما خدماتكم؟",
                "knowledge": [{"title": "الخدمات", "answer": "نقدم تطوير المواقع."}],
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 503)

    def test_pdf_anonymous_request_is_denied(self) -> None:
        response = self.client.post("/api/knowledge/extract-pdf")
        self.assertEqual(response.status_code, 401)

    @override_settings(SUPABASE_URL="https://example.invalid")
    @patch.dict(os.environ, {"SUPABASE_PUBLISHABLE_KEY": "fixture-public"})
    @patch("chat_api.views.urlopen", return_value=BytesIO(b"false"))
    @patch("chat_api.views.PdfReader")
    def test_pdf_requires_knowledge_manage(self, parser, rpc) -> None:
        upload = SimpleUploadedFile("test.pdf", b"fixture", content_type="application/pdf")
        response = self.client.post("/api/knowledge/extract-pdf", {"file": upload}, HTTP_AUTHORIZATION="Bearer fixture")
        self.assertEqual(response.status_code, 403)
        parser.assert_not_called()
        request = rpc.call_args.args[0]
        self.assertEqual(json.loads(request.data), {
            "requested_module": "knowledge",
            "requested_actions": ["view", "create", "manage"],
        })
        self.assertEqual(request.headers["Authorization"], "Bearer fixture")

    @override_settings(SUPABASE_URL="https://example.invalid")
    @patch.dict(os.environ, {"SUPABASE_PUBLISHABLE_KEY": "fixture-public"})
    @patch("chat_api.views.urlopen", return_value=BytesIO(b"true"))
    def test_pdf_file_is_required(self, _rpc) -> None:
        response = self.client.post("/api/knowledge/extract-pdf", HTTP_AUTHORIZATION="Bearer fixture")
        self.assertEqual(response.status_code, 400)

    @override_settings(SUPABASE_URL="https://example.invalid")
    @patch.dict(os.environ, {"SUPABASE_PUBLISHABLE_KEY": "fixture-public"})
    @patch("chat_api.views.urlopen", return_value=BytesIO(b"true"))
    def test_invalid_pdf_is_rejected(self, _rpc) -> None:
        upload = SimpleUploadedFile("invalid.pdf", b"not a real pdf", content_type="application/pdf")
        response = self.client.post("/api/knowledge/extract-pdf", {"file": upload}, HTTP_AUTHORIZATION="Bearer fixture")
        self.assertEqual(response.status_code, 400)

    @override_settings(SUPABASE_URL="https://example.invalid")
    @patch.dict(os.environ, {"SUPABASE_PUBLISHABLE_KEY": "fixture-public"})
    @patch("chat_api.views.urlopen", return_value=BytesIO(b"true"))
    def test_authorized_employee_can_extract_pdf(self, _rpc) -> None:
        fixture = Path(__file__).resolve().parents[2] / "supabase/tests/fixtures/rbac-local/knowledge-document.pdf"
        upload = SimpleUploadedFile("knowledge.pdf", fixture.read_bytes(), content_type="application/pdf")
        response = self.client.post("/api/knowledge/extract-pdf", {"file": upload}, HTTP_AUTHORIZATION="Bearer fixture")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["chunks"], ["AWEXEN knowledge authorization fixture."])
