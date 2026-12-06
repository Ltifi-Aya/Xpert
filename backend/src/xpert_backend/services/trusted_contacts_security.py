"""Password and opaque bearer-token helpers."""

from __future__ import annotations

import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

password_hasher = PasswordHasher()
_dummy_password_hash = password_hasher.hash("not-a-real-Xpert-password")


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return password_hasher.verify(password_hash, password)
    except (InvalidHashError, VerificationError, VerifyMismatchError):
        return False


def new_bearer_token() -> str:
    return secrets.token_urlsafe(32)


def new_invitation_code() -> str:
    return secrets.token_urlsafe(16)


def digest_secret(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def dummy_password_hash() -> str:
    return _dummy_password_hash
