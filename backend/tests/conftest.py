from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from xpert_backend.main import create_app
from xpert_backend.settings import Settings


@pytest.fixture
def client() -> Iterator[TestClient]:
    app = create_app(
        Settings(
            _env_file=None,
            environment="test",
            session_code_ttl_seconds=600,
            session_code_max_attempts=3,
        )
    )
    with TestClient(app) as test_client:
        yield test_client
