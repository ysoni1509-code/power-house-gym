# auth.py: owner login (phone/Gmail + password), password change, recovery code, JWT tokens
import os
import time
import hmac
import hashlib
import secrets
import jwt
from dotenv import load_dotenv
from db import conn

load_dotenv()
JWT_SECRET = os.getenv("JWT_SECRET")
ADMIN_RESET_KEY = os.getenv("ADMIN_RESET_KEY")   # optional: lets the developer reset the password
TOKEN_DAYS = 7
MAX_FAILS = 5
LOCK_SECONDS = 300
MIN_PASSWORD = 8
CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # no 0/O/1/I to avoid mix-ups

# Single owner row; token_version is bumped on password change to log out other devices
c = conn.cursor()
c.execute("""CREATE TABLE IF NOT EXISTS owner (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    phone TEXT,
    email TEXT,
    password TEXT NOT NULL,
    token_version INTEGER NOT NULL DEFAULT 1,
    recovery_hash TEXT
)""")
conn.commit()
# Older databases: add the recovery column if it is missing
try:
    c.execute("ALTER TABLE owner ADD COLUMN recovery_hash TEXT")
    conn.commit()
except Exception:
    pass

lock = {"fails": 0, "until": 0}           # login attempts
recover_lock = {"fails": 0, "until": 0}   # recovery / admin reset attempts


def _is_locked(state):
    return time.time() < state["until"]


def _register_fail(state):
    state["fails"] += 1
    if state["fails"] >= MAX_FAILS:
        state.update(fails=0, until=time.time() + LOCK_SECONDS)


def _hash_password(password):
    salt = os.urandom(16)
    h = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return salt.hex() + ":" + h.hex()


def _check_password(password, stored):
    salt_hex, h_hex = stored.split(":")
    h = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), n=2**14, r=8, p=1)
    return hmac.compare_digest(h.hex(), h_hex)


def _new_code():
    raw = "".join(secrets.choice(CODE_CHARS) for _ in range(12))
    return "-".join(raw[i:i + 4] for i in range(0, 12, 4))


def _clean_code(code):
    return code.replace("-", "").replace(" ", "").upper()


def _owner():
    c.execute("SELECT phone, email, password, token_version, recovery_hash FROM owner WHERE id = 1")
    return c.fetchone()


def _make_token(version):
    return jwt.encode(
        {"sub": "owner", "ver": version, "exp": int(time.time()) + TOKEN_DAYS * 86400},
        JWT_SECRET, algorithm="HS256",
    )


# Used by create_owner.py; returns the recovery code (shown only once)
def set_owner(phone, email, password):
    code = _new_code()
    c.execute(
        """INSERT INTO owner (id, phone, email, password, recovery_hash) VALUES (1, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET phone = excluded.phone, email = excluded.email,
           password = excluded.password, recovery_hash = excluded.recovery_hash,
           token_version = token_version + 1""",
        (phone.strip(), email.strip().lower(), _hash_password(password),
         _hash_password(_clean_code(code))),
    )
    conn.commit()
    return code


def login(identifier, password):
    if _is_locked(lock):
        return {"ok": False, "message": "Bahut galat try hue, kuch der baad aao."}
    row = _owner()
    if not row:
        return {"ok": False, "message": "Owner account nahi bana, create_owner.py chalao."}
    ident = identifier.strip().lower()
    if ident in (row[0], row[1]) and _check_password(password, row[2]):
        lock["fails"] = 0
        return {"ok": True, "token": _make_token(row[3])}
    _register_fail(lock)
    return {"ok": False, "message": "Number/Gmail ya password galat he."}


def change_password(old_password, new_password):
    row = _owner()
    if not row or not _check_password(old_password, row[2]):
        return {"ok": False, "message": "Purana password galat he."}
    if len(new_password) < MIN_PASSWORD:
        return {"ok": False, "message": f"Naya password kam se kam {MIN_PASSWORD} akshar ka ho."}
    if new_password == old_password:
        return {"ok": False, "message": "Naya password purane jaisa nahi ho sakta."}
    c.execute(
        "UPDATE owner SET password = ?, token_version = token_version + 1 WHERE id = 1",
        (_hash_password(new_password),),
    )
    conn.commit()
    # New token keeps this device logged in; all others become invalid
    return {"ok": True, "message": "Password badal gaya. Baaki devices logout ho gaye.",
            "token": _make_token(row[3] + 1)}


# Sets a new password, makes a fresh recovery code and logs out every device
def _reset_password(new_password):
    if len(new_password) < MIN_PASSWORD:
        return {"ok": False, "message": f"Naya password kam se kam {MIN_PASSWORD} akshar ka ho."}
    code = _new_code()
    c.execute(
        "UPDATE owner SET password = ?, recovery_hash = ?, token_version = token_version + 1 WHERE id = 1",
        (_hash_password(new_password), _hash_password(_clean_code(code))),
    )
    conn.commit()
    return {"ok": True, "message": "Password badal gaya.", "recovery_code": code}


# Owner forgot the password: the saved recovery code proves it is the owner
def recover(code, new_password):
    if _is_locked(recover_lock):
        return {"ok": False, "message": "Bahut galat try hue, kuch der baad aao."}
    row = _owner()
    if not row or not row[4] or not _check_password(_clean_code(code), row[4]):
        _register_fail(recover_lock)
        return {"ok": False, "message": "Recovery code galat he."}
    return _reset_password(new_password)


# Developer reset: needs ADMIN_RESET_KEY from the server environment
def admin_reset(key, new_password):
    if not ADMIN_RESET_KEY or not _owner() or _is_locked(recover_lock):
        return {"ok": False, "message": "Admin reset abhi band he."}
    if not hmac.compare_digest(key.encode(), ADMIN_RESET_KEY.encode()):
        _register_fail(recover_lock)
        return {"ok": False, "message": "Key galat he."}
    return _reset_password(new_password)


# Logged-in owner asks for a new recovery code (needs the current password)
def new_recovery_code(password):
    if _is_locked(lock):
        return {"ok": False, "message": "Bahut galat try hue, kuch der baad aao."}
    row = _owner()
    if not row or not _check_password(password, row[2]):
        _register_fail(lock)
        return {"ok": False, "message": "Password galat he."}
    code = _new_code()
    c.execute("UPDATE owner SET recovery_hash = ? WHERE id = 1", (_hash_password(_clean_code(code)),))
    conn.commit()
    return {"ok": True, "recovery_code": code}


def token_ok(token):
    try:
        data = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except Exception:
        return False
    row = _owner()
    return bool(row) and data.get("ver") == row[3]