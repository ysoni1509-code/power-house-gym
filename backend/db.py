import os
import sqlite3,threading
from datetime import datetime, date, timedelta
from dateutil.relativedelta import relativedelta
from validation import parse_date,check
from backup import make_backup

DB_PATH = os.path.join(os.path.dirname(__file__), "gym.db")
conn = sqlite3.connect(DB_PATH, check_same_thread=False)
# Every thread gets its own cursor, so parallel requests do not clash
_local = threading.local()


class _ThreadCursor:
    def __getattr__(self, name):
        if not hasattr(_local, "cur"):
            _local.cur = conn.cursor()
        return getattr(_local.cur, name)


cur = _ThreadCursor()

cur.execute("""
CREATE TABLE IF NOT EXISTS members(
id INTEGER PRIMARY KEY AUTOINCREMENT,
name TEXT,
phone TEXT UNIQUE,
birthday TEXT,
start_date TEXT,
end_date TEXT,
plan_months INTEGER
)
""")
conn.commit()

#Old databases may miss the plan_months column, so add it once
columns = [c[1] for c in cur.execute("PRAGMA table_info(members)").fetchall()]
if "plan_months" not in columns:
    cur.execute("ALTER TABLE members ADD COLUMN plan_months INTEGER")
    conn.commit()

# Payment columns (total aur due), purane database me ek bar jud jaayenge
columns = [c[1] for c in cur.execute("PRAGMA table_info(members)").fetchall()]
if "total_amount" not in columns:
    cur.execute("ALTER TABLE members ADD COLUMN total_amount INTEGER DEFAULT 0")
if "due_amount" not in columns:
    cur.execute("ALTER TABLE members ADD COLUMN due_amount INTEGER DEFAULT 0")
conn.commit()

def add_member(name, phone, birthday, plan_months, start_date): 
    err = check(name=name, phone=phone, birthday=birthday, plan_months=plan_months, start_date=start_date)
    if err:
        return err
    start = datetime.strptime(start_date, "%Y-%m-%d").date() 
    end = start + relativedelta(months=plan_months)
    try:
        cur.execute(
            "INSERT INTO members (name, phone, birthday, start_date, end_date,plan_months) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (name, phone, birthday, str(start), str(end),plan_months)
        )
        conn.commit() 
        return f"{name} add ho gya. membership {start} se {end} tak."
    except sqlite3.IntegrityError:
        return F"ye phone number ({phone}) pehle se he."


def get_total():
    cur.execute("SELECT * FROM members")
    return cur.fetchall()

def get_active():
    today = str(date.today())
    cur.execute("SELECT*FROM members WHERE end_date >= ?", (today,))
    return cur.fetchall()

def get_inactive():
    today = str(date.today())
    cur.execute("SELECT * FROM members WHERE end_date < ?", (today,))
    return cur.fetchall()

def get_expiring_soon(days=7):
    today = date.today()
    last = today + timedelta(days=days)
    cur.execute(
        "SELECT * FROM members WHERE end_date >= ? AND end_date <= ?",
        (str(today), str(last))
    )
    return cur.fetchall()

def get_birthdays_soon(days = 7):
    today = date.today()
    result = []
    cur.execute("SELECT * FROM members")
    for member in cur.fetchall():
        bday = datetime.strptime(member[3], "%Y-%m-%d").date()
        try:
            next_bday = bday.replace(year=today.year)
        except ValueError:
            next_bday = date(today.year, 3, 1)
        if next_bday < today:
                try:
                    next_bday = bday.replace(year=today.year + 1)
                except ValueError:
                    next_bday = date(today.year + 1, 3, 1)
        if 0 <= (next_bday - today).days <= days:
            result.append(member)
    return result

def count_members(status = "total"):
    today = str(date.today())
    if status == "total":
        cur.execute("SELECT COUNT(*) FROM members")
    elif status == "active":
        cur.execute("SELECT COUNT(*) FROM members WHERE end_date >= ?", (today,))
    elif status == "inactive":
        cur.execute("SELECT COUNT(*) FROM members WHERE end_date < ?", (today,))
    else:
        return "status galt he: total, active ya inactive likho"
    return cur. fetchone()[0]

def find_member(query):
    like = f"%{query}%"
    cur.execute("SELECT * FROM members WHERE name like ? or phone like ?",(like, like))
    today = str(date.today())
    result = []
    for m in cur.fetchall():
        if m [5] >= today:
            status = "active"
        else:
            status = "inactive"
        result.append({
            "name": m[1],
            "phone": m[2],
            "birthday": m[3],
            "start_date": m[4],
            "end_date": m[5],
            "status": status
        })
    return result

def renew_member(name, phone, months, start_date):
    err = check(phone=phone, plan_months=months, start_date=start_date)
    if err:
        return err
    if parse_date(start_date) is None:
        return "Date galat he. YYYY-MM-DD format mein do."
    cur.execute("SELECT name FROM members WHERE phone = ?", (phone,))
    row = cur.fetchone()
    if row is None:
        return f"{phone} number ka koi member nhi mila"
    if name.lower() not in row[0].lower():
        return f"name match nhi huua. es number pr {row[0]} he"
    start = datetime.strptime(start_date, "%Y-%m-%d").date()
    end = start + relativedelta(months=months)
    cur.execute(
        "update members SET  start_date = ?, end_date = ? WHERE phone = ?",
        (str(start), str(end), phone)
    )
    conn.commit()
    return f"{row[0]} ka renewal ho gya, {start} se {end} tak."

def delete_member(phone):
    make_backup("before-delete")
    cur.execute("DELETE FROM members WHERE phone = ?", (phone,))
    conn.commit()
    if cur.rowcount == 0:
        return f"{phone} number ka koi member nhi mila"
    return f"{phone} wala member delete ho gya"

def update_member(phone, field, value):
    allowed = ["name", "phone", "birthday", "start_date", "end_date"]

    if field not in allowed:
        return f"Ye field badal nahi sakte. Ye badal sakte ho: {allowed}"

    err = check(**{field: value})
    if err:
        return err

    if field == "start_date":
        cur.execute(
            "SELECT plan_months FROM members WHERE phone = ?",
            (phone,)
        )
        row = cur.fetchone()

        if row is None:
            return f"{phone} number ka koi member nahi mila."

        months = row[0]

        if months is None:
            return "Is member ka plan database mein nahi mila."

        start = parse_date(value)
        end = start + relativedelta(months=months)

        cur.execute(
            "UPDATE members SET start_date = ?, end_date = ? WHERE phone = ?",
            (str(start), str(end), phone)
        )

    else:
        try:
            cur.execute(
                f"UPDATE members SET {field} = ? WHERE phone = ?",
                (value, phone)
            )
        except sqlite3.IntegrityError:
            return f"{value} number kisi aur member ka pehle se he."

    conn.commit()

    if cur.rowcount == 0:
        return f"{phone} number ka koi member nahi mila."

    if field == "start_date":
        return f"Start date {start} aur end date {end} kar di."

    return f"{field} badal kar {value} kar diya."

def change_plan(phone, months):
    err = check(plan_months=months)
    if err:
        return err
    cur.execute("SELECT start_date FROM members WHERE phone = ?", (phone,))
    row = cur.fetchone()
    if row is None:
        return f"{phone} number ka koi member nahi mila."
    start = parse_date(row[0])
    new_end = start + relativedelta(months=months)
    cur.execute("UPDATE members SET end_date = ? WHERE phone = ?", (str(new_end), phone))
    conn.commit()
    return f"Plan {months} mahine ka kar diya. Nayi end date: {new_end}."

def rows_to_dicts(rows):
    return [{"name": m[1], "phone": m[2], "birthday": m[3],
             "start_date": m[4], "end_date": m[5]} for m in rows]

def list_members(status="total"):
    if status == "active":
        rows = get_active()
    elif status == "inactive":
        rows = get_inactive()
    else:
        rows = get_total()
    return rows_to_dicts(rows)

def expiring_soon(days=7):
    return rows_to_dicts(get_expiring_soon(days))

def birthdays_soon(days=7):
    return rows_to_dicts(get_birthdays_soon(days))

def check_payment(total, due):
    if total < 0 or due < 0:
        return "Payment 0 se kam nahi ho sakta."
    if due > total:
        return "Due, total se zyada nahi ho sakta."
    return None


def set_payment(phone, total, due):
    err = check_payment(total, due)
    if err:
        return err
    cur.execute("SELECT name FROM members WHERE phone = ?", (phone,))
    row = cur.fetchone()
    if row is None:
        return f"{phone} number ka koi member nhi mila"
    cur.execute(
        "UPDATE members SET total_amount = ?, due_amount = ? WHERE phone = ?",
        (total, due, phone),
    )
    conn.commit()
    if due == 0:
        return f"{row[0]} ka payment poora ho gya, koi due nhi."
    return f"{row[0]} ka payment update ho gya. Total {total}, due {due}."


def due_members():
    cur.execute(
        "SELECT name, phone, total_amount, due_amount FROM members "
        "WHERE due_amount > 0 ORDER BY due_amount DESC"
    )
    return [
        {"name": r[0], "phone": r[1], "total": r[2], "due": r[3]}
        for r in cur.fetchall()
    ]

def add_member_paid(name, phone, birthday, plan_months, start_date,
                    total_amount=0, due_amount=0):
    err = check_payment(total_amount, due_amount)
    if err:
        return err
    existed = cur.execute("SELECT 1 FROM members WHERE phone = ?", (phone,)).fetchone()
    result = add_member(name, phone, birthday, plan_months, start_date)
    exists_now = cur.execute("SELECT 1 FROM members WHERE phone = ?", (phone,)).fetchone()
    if not existed and exists_now:
        set_payment(phone, total_amount, due_amount)
    return result


def renew_member_paid(name, phone, months, start_date,
                      total_amount=0, due_amount=0):
    err = check_payment(total_amount, due_amount)
    if err:
        return err
    result = renew_member(name, phone, months, start_date)
    if "renewal ho gya" in str(result):
        set_payment(phone, total_amount, due_amount)
    return result

def get_member(phone):
    cur.execute(
        "SELECT name, phone, birthday, start_date, end_date, plan_months, "
        "total_amount, due_amount FROM members WHERE phone = ?",
        (phone,),
    )
    r = cur.fetchone()
    if r is None:
        return None
    return {
        "name": r[0], "phone": r[1], "birthday": r[2],
        "start_date": r[3], "end_date": r[4], "plan_months": r[5],
        "total": r[6] or 0, "due": r[7] or 0,
    }

