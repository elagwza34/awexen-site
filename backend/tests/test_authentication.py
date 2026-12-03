import json
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.authentication import SupabaseJWTAuthentication
from apps.accounts.models import User


@pytest.mark.django_db
@override_settings(
    SUPABASE_URL="https://example.supabase.co",
    SUPABASE_JWT_SECRET="test-signing-secret-with-enough-length",
    SUPABASE_JWT_AUDIENCE="authenticated",
)
def test_signed_supabase_identity_is_synced_into_django():
    now = datetime.now(UTC)
    subject = uuid4()
    token = jwt.encode(
        {
            "sub": str(subject),
            "email": "manager@example.com",
            "aud": "authenticated",
            "iss": "https://example.supabase.co/auth/v1",
            "iat": now,
            "exp": now + timedelta(minutes=10),
            "app_metadata": {"role": "admin"},
            "user_metadata": {"full_name": "Employee"},
        },
        "test-signing-secret-with-enough-length",
        algorithm="HS256",
    )

    client = APIClient()
    response = client.get("/api/v1/me/", HTTP_AUTHORIZATION=f"Bearer {token}")

    assert response.status_code == 200
    user = User.objects.get(pk=subject)
    assert user.full_name == "Employee"


@pytest.mark.django_db
@override_settings(
    SUPABASE_URL="https://example.supabase.co",
    SUPABASE_JWT_SECRET="test-signing-secret-with-enough-length",
    SUPABASE_JWT_AUDIENCE="authenticated",
)
def test_recreated_supabase_identity_reuses_existing_user_by_email():
    existing = User.objects.create(email="learner@example.com", full_name="Existing Account")
    new_subject = uuid4()
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": str(new_subject),
            "email": "LEARNER@example.com",
            "aud": "authenticated",
            "iss": "https://example.supabase.co/auth/v1",
            "iat": now,
            "exp": now + timedelta(minutes=10),
            "app_metadata": {},
            "user_metadata": {"full_name": "Recreated Account"},
        },
        "test-signing-secret-with-enough-length",
        algorithm="HS256",
    )

    response = APIClient().get("/api/v1/me/", HTTP_AUTHORIZATION=f"Bearer {token}")

    assert response.status_code == 200
    assert User.objects.count() == 1
    existing.refresh_from_db()
    assert existing.full_name == "Recreated Account"


@pytest.mark.django_db
def test_current_account_requires_authentication():
    assert APIClient().get("/api/v1/me/").status_code == 401


@pytest.mark.django_db
@pytest.mark.parametrize("algorithm", ["ES256", "RS256"])
@override_settings(
    SUPABASE_URL="https://example.invalid",
    SUPABASE_JWT_SECRET="",
    SUPABASE_JWT_AUDIENCE="authenticated",
)
def test_asymmetric_identity_checks_signature_and_audience(algorithm, monkeypatch):
    if algorithm == "ES256":
        key = ec.generate_private_key(ec.SECP256R1())
        public_jwk = jwt.algorithms.ECAlgorithm.to_jwk(key.public_key())
    else:
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        public_jwk = jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key())
    jwk = {**json.loads(public_jwk), "kid": "synthetic-key", "alg": algorithm, "use": "sig"}
    monkeypatch.setattr(SupabaseJWTAuthentication, "_jwks_client", None)
    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", lambda _client: {"keys": [jwk]})
    subject = uuid4()
    claims = {
        "sub": str(subject),
        "email": "employee@example.invalid",
        "aud": "authenticated",
        "iss": "https://example.invalid/auth/v1",
        "exp": datetime.now(UTC) + timedelta(minutes=10),
    }
    client = APIClient()

    def request(payload):
        token = jwt.encode(payload, key, algorithm=algorithm, headers={"kid": "synthetic-key"})
        return client.get("/api/v1/me/", HTTP_AUTHORIZATION=f"Bearer {token}")

    assert request({**claims, "aud": "another-app"}).status_code == 401
    assert not User.objects.filter(pk=subject).exists()
    assert request(claims).status_code == 200
    assert User.objects.filter(pk=subject).exists()
