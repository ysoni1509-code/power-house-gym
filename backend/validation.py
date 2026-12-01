#validation.py pydantic rules that check nmember data befor it reaches the database
from datetime import datetime, date, timedelta
from pydantic import BaseModel, field_validator,ValidationError

# returns a date for "y-m-d" text, or none if the format is wrong
def parse_date(text):
    try:
        return datetime.strptime(text, "%Y-%m-%d").date()
    except ValueError:
        return None

# one modal for all member firlds: each validator below checks one rile
class MemberIn(BaseModel):
    name: str | None = None
    phone: str | None = None
    birthday: str | None = None
    plan_months: int | None = None
    start_date: str | None = None
    end_date: str | None = None

    @field_validator("name")
    @classmethod
    def name_check(cls, v):
        if len(v.strip()) < 2:
            raise ValueError("Naam sahi nahi likha, dobara batao.")
        return v.strip()

    @field_validator("phone")
    @classmethod
    def phone_check(cls, v):
        if not (v.isdigit() and len(v) == 10):
            raise ValueError(f"Phone number 10 digit ka hona chahiye, aapne {len(v)} digit likhe.")
        return v

    @field_validator("birthday")
    @classmethod
    def birthday_check(cls, v):
        d = parse_date(v)
        if d is None:
            raise ValueError("Birthday YYYY-MM-DD format mein do.")
        if not 10 <= (date.today() - d).days / 365 <= 90:
            raise ValueError("Birthday sahi nahi lag raha (umar 10 se 90 ke beech), dobara batao.")
        return v

    @field_validator("plan_months")
    @classmethod
    def months_check(cls, v):
        if not 1 <= v <= 24:
            raise ValueError("Plan 1 se 24 mahine ke beech hona chahiye.")
        return v

    @field_validator("start_date", "end_date")
    @classmethod
    def date_check(cls, v):
        if parse_date(v) is None:
            raise ValueError("Date galat he. YYYY-MM-DD format mein do.")
        return v

# return the first error massage, or none the data is vaild
def check(**data):
    try:
        MemberIn(**data)
        return None
    except ValidationError as e:
        return e.errors()[0]["msg"].replace("Value error, ", "")
