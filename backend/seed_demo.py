# Demo mode only: fills an empty database with a demo owner and fake members.
# It runs only when DEMO_MODE=1, so your real local data is never touched.
import os
from datetime import date, timedelta
from dateutil.relativedelta import relativedelta
import db
import auth

DEMO_PHONE = os.getenv("DEMO_OWNER_PHONE", "9000000000")
DEMO_EMAIL = os.getenv("DEMO_OWNER_EMAIL", "demo@powerhouse.gym")
DEMO_PASSWORD = os.getenv("DEMO_OWNER_PASSWORD", "Demo@12345")

# (name, phone, end_date offset in days from today, plan months, total, due, birthday offset)
# Dates are relative to today, so the demo always looks alive.
MEMBERS = [
    ("Rahul Sharma", "9000000001", 80, 3, 4500, 0, 120),
    ("Aman Verma", "9000000002", 25, 1, 1500, 0, 200),
    ("Priya Singh", "9000000003", 200, 6, 8000, 0, 90),
    ("Karan Mehta", "9000000004", 4, 3, 4500, 1500, 3),
    ("Neha Gupta", "9000000005", 6, 1, 1500, 0, 150),
    ("Vikram Yadav", "9000000006", -10, 1, 1500, 500, 260),
    ("Sana Khan", "9000000007", -40, 3, 4500, 0, 40),
    ("Rohit Jain", "9000000008", 340, 12, 14000, 4000, 75),
    ("Isha Patel", "9000000009", 50, 3, 4500, 0, 6),
    ("Deepak Kumar", "9000000010", 15, 1, 1500, 0, 310),
    ("Anjali Nair", "9000000011", 100, 6, 8000, 2000, 180),
    ("Mohit Arora", "9000000012", -75, 1, 1500, 1500, 230),
    ("Pooja Reddy", "9000000013", 160, 6, 8000, 0, 55),
    ("Arjun Das", "9000000014", 3, 12, 14000, 0, 280),
    ("Kavya Iyer", "9000000015", -5, 3, 4500, 0, 100),
]


def _birthday(offset, year):
    d = date.today() + timedelta(days=offset)
    try:
        return d.replace(year=year)
    except ValueError:  # 29 Feb in a non-leap year
        return d.replace(year=year, day=28)


def seed_demo():
    if os.getenv("DEMO_MODE") != "1":
        return

    # demo owner, only if there is no owner yet
    has_owner = db.cur.execute("SELECT 1 FROM owner WHERE id = 1").fetchone()
    if not has_owner:
        auth.set_owner(DEMO_PHONE, DEMO_EMAIL, DEMO_PASSWORD)

    # demo members, only if the table is empty
    count = db.cur.execute("SELECT COUNT(*) FROM members").fetchone()[0]
    if count > 0:
        return
    today = date.today()
    for i, (name, phone, end_off, months, total, due, bday_off) in enumerate(MEMBERS):
        end = today + timedelta(days=end_off)
        start = end - relativedelta(months=months)
        db.cur.execute(
            "INSERT INTO members (name, phone, birthday, start_date, end_date, "
            "plan_months, total_amount, due_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (name, phone, str(_birthday(bday_off, 1990 + i % 10)), str(start), str(end),
             months, total, due),
        )
    db.conn.commit()