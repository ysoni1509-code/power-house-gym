import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

BASE = Path(__file__).parent
DB_FILE = BASE / "gym.db"
BACKUP_DIR = BASE / "backups"
KEEP = 30  # itne backup rakhne he, purane hat jaayenge


def make_backup(tag="auto"):
    BACKUP_DIR.mkdir(exist_ok=True)

    # auto backup 6 ghante me ek hi bar (server reload pe bhar na jaye)
    if tag == "auto":
        for f in BACKUP_DIR.glob("gym_*_auto.db"):
            if datetime.now() - datetime.fromtimestamp(f.stat().st_mtime) < timedelta(hours=6):
                return None

    dest = BACKUP_DIR / f"gym_{datetime.now():%Y-%m-%d_%H-%M-%S}_{tag}.db"
    src = sqlite3.connect(DB_FILE)
    dst = sqlite3.connect(dest)
    with dst:
        src.backup(dst)  # SQLite ka safe backup, server chalu ho tab bhi chalta he
    dst.close()
    src.close()

    for old in sorted(BACKUP_DIR.glob("gym_*.db"))[:-KEEP]:
        old.unlink()
    return dest


if __name__ == "__main__":
    print("Backup bana:", make_backup("manual"))