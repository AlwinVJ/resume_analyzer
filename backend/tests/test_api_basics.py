import pytest
from fastapi.testclient import TestClient

import api.main as main
from configs.settings import Settings

client = TestClient(main.app)


def test_root_ok():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "Resume Screening API"}


def test_health_ok_without_blocking():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_ready_reports_storage_and_model_state(tmp_path, monkeypatch):
    cfg = Settings(STORAGE_DIR=tmp_path / "missing_storage")
    monkeypatch.setattr(main, "settings", cfg)
    not_ready = client.get("/ready")
    assert not_ready.status_code == 503
    assert not_ready.json()["storage_ready"] is False

    cfg.ensure_storage_dirs()
    monkeypatch.setattr(main, "_lifespan_started", False)
    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"
    assert ready.json()["storage_ready"] is True


@pytest.mark.parametrize("origin", ["http://localhost:3000", "http://localhost:5173"])
def test_cors_allows_frontend_origin(origin):
    response = client.options(
        "/screen",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin


def test_cors_rejects_unknown_origin():
    response = client.options(
        "/screen",
        headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in response.headers


def test_frontend_origins_parsing_and_wildcard_rejection():
    cfg = Settings(FRONTEND_ORIGINS="http://localhost:5173/, https://resume.vercel.app/")
    assert cfg.allowed_origins == ["http://localhost:5173", "https://resume.vercel.app"]

    with pytest.raises(ValueError, match="Wildcard"):
        Settings(FRONTEND_ORIGINS="*")

    with pytest.raises(ValueError, match="Wildcard"):
        Settings(FRONTEND_ORIGINS="https://*.vercel.app")
