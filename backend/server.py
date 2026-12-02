 #server.py: FastAPI backend (REST endpoints + AI chat) for the Power House Gym app
import os
import time
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
import db
import agent
import auth
from backup import make_backup
from seed_demo import seed_demo

IS_PROD = os.getenv("APP_ENV") == "production"

ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
ORIGINS += ["http://localhost:5173", "http://127.0.0.1:5173"]

app = FastAPI(
    title="Power House Gym",
    docs_url=None if IS_PROD else "/docs",
    redoc_url=None,
    openapi_url=None if IS_PROD else "/openapi.json",
)

@app.on_event("startup")
def startup_backup():
    make_backup()

@app.on_event("startup")
def startup_seed():
    seed_demo()

PUBLIC = ("/auth/login", "/auth/recover", "/auth/admin-reset", "/docs", "/openapi.json", "/health")

# Every request except login and docs needs a valid token
@app.middleware("http")
async def require_login(request: Request, call_next):
    if request.method == "OPTIONS" or request.url.path.startswith(PUBLIC):
        return await call_next(request)
    header = request.headers.get("Authorization", "")
    if not (header.startswith("Bearer ") and auth.token_ok(header[7:])):
        return JSONResponse({"detail": "Login zaruri he."}, status_code=401)
    return await call_next(request)

# Allow the React dev server to call this API (update origins when deploying)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {"ok": True}

#request bodies, validated by pydantic
class NewMember(BaseModel):
    name: str
    phone: str
    birthday: str
    plan_months: int
    start_date: str
    total_amount: int = 0
    due_amount: int = 0

class Renew(BaseModel):
    name: str
    months: int
    start_date: str
    total_amount: int = 0
    due_amount: int = 0

class Edit(BaseModel):
    field: str
    value: str

class Plan(BaseModel):
    months: int

class Payment(BaseModel):
    total: int
    due: int

class Chat(BaseModel):
    message: str

class Confirm(BaseModel):
    yes: bool

class LoginIn(BaseModel):
    identifier: str
    password: str

class PasswordChange(BaseModel):
    old_password: str
    new_password: str

class RecoverIn(BaseModel):
    code: str
    new_password: str

class AdminResetIn(BaseModel):
    key: str
    new_password: str

class PasswordOnly(BaseModel):
    password: str

@app.get("/counts")
def counts():
    return {s: db.count_members(s) for s in ["total", "active", "inactive"]}

@app.get("/members")
def members(status: str = "total"):
    return db.list_members(status)

@app.get("/members/search")
def search(q: str):
    return db.find_member(q)

@app.get("/members/expiring")
def expiring(days: int = 7):
    return db.expiring_soon(days)

@app.get("/members/birthdays")
def birthdays(days: int = 7):
    return db.birthdays_soon(days)

@app.get("/members/dues")
def dues():
    return db.due_members()

@app.get("/members/{phone}")
def member_detail(phone: str):
    m = db.get_member(phone)
    if m is None:
        raise HTTPException(status_code=404, detail="Member nhi mila")
    return m

@app.put("/members/{phone}/payment")
def payment(phone: str, p: Payment):
    return done(db.set_payment(phone, p.total, p.due))

def done(result):
    ok = ["ho gaya", "ho gya", "kar diya", "add ho", "delete ho", "renew ho", "hata diya", "badal"]
    text = str(result).lower()
    if not any(w in text for w in ok):
        raise HTTPException(status_code=400, detail=result)
    return {"message": result}

@app.post("/members")
def add(m: NewMember):
    err = db.check_payment(m.total_amount, m.due_amount)
    if err:
        raise HTTPException(status_code=400, detail=err)
    res = done(db.add_member(m.name, m.phone, m.birthday, m.plan_months, m.start_date))
    db.set_payment(m.phone, m.total_amount, m.due_amount)
    return res

@app.post("/members/{phone}/renew")
def renew(phone: str, r: Renew):
    err = db.check_payment(r.total_amount, r.due_amount)
    if err:
        raise HTTPException(status_code=400, detail=err)
    res = done(db.renew_member(r.name, phone, r.months, r.start_date))
    db.set_payment(phone, r.total_amount, r.due_amount)
    return res

@app.put("/members/{phone}")
def edit(phone: str, e: Edit):
    return done(db.update_member(phone, e.field, e.value))

@app.put("/members/{phone}/plan")
def plan(phone: str, p: Plan):
    return done(db.change_plan(phone, p.months))

@app.delete("/members/{phone}")
def remove(phone: str):
    make_backup("before-delete")
    return done(db.delete_member(phone))

@app.post("/chat")
def chat(c: Chat):
    t0 = time.perf_counter()
    out = agent.chat_web(c.message)
    print(f"[chat] {time.perf_counter() - t0:.1f} sec")
    return out

@app.post("/chat/confirm")
def chat_confirm(c: Confirm):
    return agent.confirm_web(c.yes)

@app.post("/auth/login")
def login(l: LoginIn):
    return auth.login(l.identifier, l.password)

@app.post("/auth/change-password")
def change_password(p: PasswordChange):
    return auth.change_password(p.old_password, p.new_password)

@app.post("/auth/recover")
def recover(r: RecoverIn):
    return auth.recover(r.code, r.new_password)

@app.post("/auth/admin-reset")
def admin_reset(a: AdminResetIn):
    return auth.admin_reset(a.key, a.new_password)

@app.post("/auth/new-recovery-code")
def new_recovery_code(p: PasswordOnly):
    return auth.new_recovery_code(p.password)