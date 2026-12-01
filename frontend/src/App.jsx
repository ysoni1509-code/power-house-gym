import { createContext, useContext, useEffect, useRef, useState } from "react"
import "./App.css";

// Adds the login token to every request that goes to our API
if (!window.__gymFetch) {
  window.__gymFetch = true;
  const originalFetch = window.fetch;
  window.fetch = (url, opts = {}) => {
    const token = getToken();
    let lang = "en";
    try { lang = localStorage.getItem("gym_lang") || "en"; } catch { /* ignore */ }
    if (String(url).startsWith(API)) {
      opts = { ...opts, headers: { ...(opts.headers || {}), "X-Lang": lang, ...(token ? { Authorization: "Bearer " + token } : {}) } };
    }
    return originalFetch(url, opts).then((res) => {
      // token expired or password changed on another device: log out
      if (res.status === 401 && !String(url).includes("/auth/")) {
        setToken(null);
        window.location.reload();
      }
      return res;
    });
  };
}

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const TOKEN_KEY = "gym_token";
const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
const setToken = (t) => {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
};

// All screen text lives here, in English and Hinglish
const TEXT = {
  en: {
    phone_or_gmail: "Phone number or Gmail", password: "Password", login: "Login",
    forgot: "Forgot password?", back_login: "Back to login",
    recover_hint: "Enter the recovery code you saved and choose a new password.",
    recovery_ph: "Recovery code (XXXX-XXXX-XXXX)", new_pw: "New password (min 8 characters)",
    new_pw_again: "New password again", reset_btn: "Reset password",
    pw_changed_code: "Password changed. Save your NEW recovery code:",
    code_note: "Write it down or take a photo. It will not be shown again.",
    go_login: "Go to login", mismatch: "The two new passwords do not match.",
    no_server: "Cannot reach the server.", login_failed: "Login failed.", reset_failed: "Reset failed.",
    settings: "Settings", change_pw: "Change password", current_pw: "Current password",
    pw_not_changed: "Password not changed.", recovery_title: "Recovery code",
    recovery_hint: "Creates a new code and cancels the old one.",
    create_code: "Create new recovery code", code_failed: "Could not create a code.",
    logout: "Logout", close: "Close", language: "Language",
    chat_hello: "Hello! What would you like to do? (for example: how many members in total)",
    chat_ph: "Type here...", send: "Send", will_happen: "⚠️ This action is about to run:",
    action: "Action", no: "No", yes_do: "Yes, do it", yes_msg: "Yes", no_msg: "No",
    chat_fallback: "Something went wrong, please try again.",
    ai_chat: "AI Assistant", back: "← Back", new_member: "New member",
    box_total: "Total", box_active: "Active", box_inactive: "Inactive",
    box_expiring: "Expiring soon (7 days)", box_birthday: "Birthday soon (7 days)",
    f_name: "Name", f_phone: "Phone", f_birthday: "Birthday", f_months: "Months", f_start: "Start date",    f_total: "Total payment (₹)",
    f_due: "Due payment (₹)",
    add_member: "Add member", renew: "Renew", change_plan: "Change plan", edit: "Edit", del: "Delete",
    f_field: "Field", f_value: "New value", save: "Save", confirm_delete: "Delete this member for good?",
    row_ends: "ends", row_bday: "birthday", search_ph: "Search name or phone...", no_member: "No member found.", ok_btn: "OK",
    fill_all: "Please fill in all fields.",
  },
  hi: {
    phone_or_gmail: "Phone number ya Gmail", password: "Password", login: "Login",
    forgot: "Password bhool gaye?", back_login: "Login pe wapas jao",
    recover_hint: "Jo recovery code save kiya tha wo daalo aur naya password chuno.",
    recovery_ph: "Recovery code (XXXX-XXXX-XXXX)", new_pw: "Naya password (kam se kam 8 akshar)",
    new_pw_again: "Naya password dobara", reset_btn: "Password reset karo",
    pw_changed_code: "Password badal gaya. Apna NAYA recovery code save karo:",
    code_note: "Kahin likh lo ya photo le lo. Ye dobara nahi dikhega.",
    go_login: "Login pe jao", mismatch: "Naya password dono jagah same likho.",
    no_server: "Server se connect nahi ho paya.", login_failed: "Login nahi hua.", reset_failed: "Reset nahi hua.",
    settings: "Settings", change_pw: "Password badlo", current_pw: "Abhi ka password",
    pw_not_changed: "Password nahi badla.", recovery_title: "Recovery code",
    recovery_hint: "Naya code banta he aur purana band ho jata he.",
    create_code: "Naya recovery code banao", code_failed: "Code nahi ban paya.",
    logout: "Logout", close: "Band karo", language: "Bhasha",
    chat_hello: "Namaste! Kya karna he? (jaise: total kitne member he)",
    chat_ph: "Yahan likho...", send: "Bhejo", will_happen: "⚠️ Ye kaam hone wala he:",
    action: "Kaam", no: "Na", yes_do: "Haan, karo", yes_msg: "Haan", no_msg: "Na",
    chat_fallback: "Kuch gadbad ho gayi, dobara try karo.",
    ai_chat: "AI Assistant", back: "← Wapas", new_member: "Naya member",
    box_total: "Total", box_active: "Active", box_inactive: "Inactive",
    box_expiring: "Expire Soon (7 din)", box_birthday: "Birthday Soon (7 din)",
    f_name: "Naam", f_phone: "Phone", f_birthday: "Birthday", f_months: "Mahine", f_start: "Shuru ki date",    f_total: "Total payment (₹)",
    f_due: "Baki (Due) payment (₹)",
    add_member: "Member jodo", renew: "Renew karo", change_plan: "Plan badlo", edit: "Sudhaar", del: "Hatao",
    f_field: "Kya badalna he", f_value: "Nayi value", save: "Save karo", confirm_delete: "Is member ko hamesha ke liye hatana he?",
    row_ends: "khatam", row_bday: "birthday", search_ph: "Naam ya phone se dhundo...", no_member: "Koi member nahi mila.", ok_btn: "Theek he",
    fill_all: "Saari jagah bharo.",
  },
};

const LangCtx = createContext({ lang: "en", setLang: () => {} });
const useLang = () => useContext(LangCtx);

// t("key") gives the text in the current language; the optional 2nd value is a fallback
function useT() {
  const { lang } = useLang();
  return (key, fallback) => TEXT[lang][key] ?? TEXT.en[key] ?? fallback ?? key;
}

function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div className="lang-switch">
      <button type="button" className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>English</button>
      <button type="button" className={lang === "hi" ? "on" : ""} onClick={() => setLang("hi")}>Hinglish</button>
    </div>
  );
}

function Login({ onLogin }) {
  const t = useT();
  const [mode, setMode] = useState("login");   // "login" | "recover" | "done"
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [newPw, setNewPw] = useState("");
  const [again, setAgain] = useState("");
  const [newCode, setNewCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  function go(next) {
    setMode(next);
    setErr("");
    setPw("");
    setCode("");
    setNewPw("");
    setAgain("");
  }

  async function post(path, body) {
    const r = await fetch(API + path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.json();
  }

  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const d = await post("/auth/login", { identifier: id, password: pw });
      if (d.ok) { setToken(d.token); onLogin(); }
      else setErr(fmtText(localize(d.message)) || t("login_failed"));
    } catch {
      setErr(t("no_server"));
    }
    setBusy(false);
  }

  async function recover(e) {
    e.preventDefault();
    if (newPw !== again) { setErr(t("mismatch")); return; }
    setBusy(true);
    setErr("");
    try {
      const d = await post("/auth/recover", { code, new_password: newPw });
      if (d.ok) { setNewCode(d.recovery_code); setMode("done"); }
      else setErr(d.message || t("reset_failed"));
    } catch {
      setErr(t("no_server"));
    }
    setBusy(false);
  }

  if (mode === "done") {
    return (
      <div className="login">
        <h1>Power House Gym</h1>
        <div className="login-card">
          <div className="login-ok">{t("pw_changed_code")}</div>
          <div className="code-box">{newCode}</div>
          <div className="login-note">{t("code_note")}</div>
          <button className="primary" onClick={() => go("login")}>{t("go_login")}</button>
        </div>
        <LangSwitch />
      </div>
    );
  }

  if (mode === "recover") {
    return (
      <div className="login">
        <h1>Power House Gym</h1>
        <form className="login-card" onSubmit={recover}>
          <div className="login-note">{t("recover_hint")}</div>
          <input placeholder={t("recovery_ph")} value={code} onChange={(e) => setCode(e.target.value)} />
          <input type="password" placeholder={t("new_pw")} value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          <input type="password" placeholder={t("new_pw_again")} value={again} onChange={(e) => setAgain(e.target.value)} />
          {err && <div className="login-err">{err}</div>}
          <button className="primary" disabled={busy}>{busy ? "..." : t("reset_btn")}</button>
          <button type="button" className="login-link" onClick={() => go("login")}>{t("back_login")}</button>
        </form>
        <LangSwitch />
      </div>
    );
  }

  return (
    <div className="login">
      <h1>Power House Gym</h1>
      <form className="login-card" onSubmit={login}>
        <input placeholder={t("phone_or_gmail")} value={id} onChange={(e) => setId(e.target.value)} />
        <input type="password" placeholder={t("password")} value={pw} onChange={(e) => setPw(e.target.value)} />
        {err && <div className="login-err">{err}</div>}
        <button className="primary" disabled={busy}>{busy ? "..." : t("login")}</button>
        <button type="button" className="login-link" onClick={() => go("recover")}>{t("forgot")}</button>
      </form>
      <LangSwitch />
    </div>
  );
}

function Settings({ onClose, onOk, onLogout }) {
  const t = useT();
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [again, setAgain] = useState("");
  const [msg, setMsg] = useState("");
  const [codePw, setCodePw] = useState("");
  const [codeMsg, setCodeMsg] = useState("");
  const [shownCode, setShownCode] = useState("");

  async function save(e) {
    e.preventDefault();
    if (newPw !== again) { setMsg(t("mismatch")); return; }
    try {
      const r = await fetch(API + "/auth/change-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ old_password: oldPw, new_password: newPw }),
      });
      const d = await r.json();
      if (d.ok) { setToken(d.token); onOk(d.message); onClose(); }
      else setMsg(d.message || t("pw_not_changed"));
    } catch {
      setMsg(t("no_server"));
    }
  }

  async function makeCode() {
    setCodeMsg("");
    setShownCode("");
    try {
      const r = await fetch(API + "/auth/new-recovery-code", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: codePw }),
      });
      const d = await r.json();
      if (d.ok) { setShownCode(d.recovery_code); setCodePw(""); }
      else setCodeMsg(d.message || t("code_failed"));
    } catch {
      setCodeMsg(t("no_server"));
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h2>{t("settings")}</h2>

        <h3>{t("language")}</h3>
        <LangSwitch />

        <h3>{t("change_pw")}</h3>
        <input className="search" type="password" placeholder={t("current_pw")} value={oldPw} onChange={(e) => setOldPw(e.target.value)} />
        <input className="search" type="password" placeholder={t("new_pw")} value={newPw} onChange={(e) => setNewPw(e.target.value)} />
        <input className="search" type="password" placeholder={t("new_pw_again")} value={again} onChange={(e) => setAgain(e.target.value)} />
        {msg && <div className="login-err">{msg}</div>}
        <button className="primary">{t("change_pw")}</button>

        <h3>{t("recovery_title")}</h3>
        <div className="login-note">{t("recovery_hint")}</div>
        <input
          className="search" type="password" placeholder={t("current_pw")} value={codePw}
          onChange={(e) => setCodePw(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); makeCode(); } }}
        />
        <button type="button" onClick={makeCode}>{t("create_code")}</button>
        {codeMsg && <div className="login-err">{codeMsg}</div>}
        {shownCode && (
          <>
            <div className="code-box">{shownCode}</div>
            <div className="login-note">{t("code_note")}</div>
          </>
        )}

        <button type="button" onClick={onLogout}>{t("logout")}</button>
        <button type="button" onClick={onClose}>{t("close")}</button>
      </form>
    </div>
  );
}

function Chat({ onChanged }) {
  const t = useT();
  const [msgs, setMsgs] = useState([{ who: "ai", key: "chat_hello" }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, ask]);

  function handle(res) {
    if (res.type === "confirm") { setAsk(res); return; }
    setAsk(null);
    setMsgs((m) => [...m, res.text ? { who: "ai", text: res.text } : { who: "ai", key: "chat_fallback" }]);
    onChanged();
  }

  async function post(path, body) {
    setBusy(true);
    try {
      const r = await fetch(API + path, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      handle(await r.json());
    } catch {
      setMsgs((m) => [...m, { who: "ai", key: "no_server" }]);
    }
    setBusy(false);
  }

  function send(e) {
    e.preventDefault();
    if (!text.trim() || busy || ask) return;
    setMsgs((m) => [...m, { who: "me", text }]);
    post("/chat", { message: text });
    setText("");
    if (inputRef.current) inputRef.current.style.height = "auto";
  }

  function answer(yes) {
    setAsk(null);
    setMsgs((m) => [...m, { who: "me", text: yes ? t("yes_msg") : t("no_msg") }]);
    post("/chat/confirm", { yes });
  }

  return (
    <div className="chat">
      <div className="chat-box">
        {msgs.map((m, i) => (
          <div key={i} className={"bubble " + m.who}>{m.key ? t(m.key) : m.text}</div>
        ))}
        {busy && <div className="bubble ai">...</div>}
        {ask && (
          <div className="confirm">
            <b>{t("will_happen")}</b>
            <div>{t("action")}: {ask.action}</div>
            {Object.entries(ask.args).map(([k, v]) => <div key={k}>{k}: {fmtText(String(v))}</div>)}
            <div className="btns">
              <button onClick={() => answer(false)}>{t("no")}</button>
              <button className="primary" onClick={() => answer(true)}>{t("yes_do")}</button>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <form className="chat-form" onSubmit={send}>
        <textarea
          ref={inputRef}
          className="search"
          rows={1}
          placeholder={t("chat_ph")}
          value={text}
          disabled={!!ask}
          onChange={(e) => {
            setText(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = Math.min(e.target.scrollHeight, 140) + "px";
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) send(e);
          }}
        />
        <button className="primary">{t("send")}</button>
      </form>
    </div>
  );
}

// Tag colour/name for a member, worked out from the end date
function statusOf(m) {
  const s = String(m.end_date || "");
  const p = s.includes("-") && s.indexOf("-") === 4 ? s.split("-") : s.split(/[-/]/).reverse();
  const end = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  const days = Math.ceil((end - new Date()) / 86400000);
  if (isNaN(days)) return "active";
  if (days < 0) return "inactive";
  if (days <= 7) return "expiring";
  return "active";
}

// The backend keeps dates as YYYY-MM-DD; on screen we show DD-MM-YYYY
const fmtText = (s) => String(s).replace(/(\d{4})-(\d{2})-(\d{2})/g, "$3-$2-$1");

// Backend messages are Hinglish. In English mode we swap known ones for English.
const EN_MESSAGES = [
  [/^(.+) add ho gya\. membership (.+) se (.+) tak\.$/, "$1 added. Membership from $2 to $3."],
  [/^ye phone number \((.+)\) pehle se he\.$/, "This phone number ($1) already exists."],
  [/^(.+) number ka koi member nhi mila$/, "No member found with number $1."],
  [/^name match nhi huua\. es number pr (.+) he$/, "Name does not match. This number belongs to $1."],
  [/^(.+) ka renewal ho gya, (.+) se (.+) tak\.$/, "$1 renewed, from $2 to $3."],
  [/^(.+) wala member delete ho gya$/, "Member with number $1 deleted."],
  [/^Date galat he\. YYYY-MM-DD format mein do\.$/, "Wrong date. Use YYYY-MM-DD format."],
  [/^Phone number 10 digit ka hona chahiye, aapne (\d+) digit likhe\.$/, "Phone number must be 10 digits, you entered $1."],
  [/^Birthday YYYY-MM-DD format mein do\.$/, "Birthday must be in YYYY-MM-DD format."],
  [/^Birthday sahi nahi lag raha \(umar 10 se 90 ke beech\), dobara batao\.$/, "Birthday does not look right (age must be between 10 and 90), please enter it again."],
  [/^Number\/Gmail ya password galat he\.$/, "Wrong number/Gmail or password."],
  [/^Bahut galat try hue, kuch der baad aao\.$/, "Too many wrong attempts, please try again later."],
  [/^Number\/Gmail ya password galat he\.$/, "Wrong number/Gmail or password."],
  [/^Bahut galat try hue, kuch der baad aao\.$/, "Too many wrong attempts, please try again later."],
];

function localize(msg) {
  let lang = "en";
  try { lang = localStorage.getItem("gym_lang") || "en"; } catch { /* ignore */ }
  if (lang !== "en" || typeof msg !== "string") return msg;
  for (const [re, out] of EN_MESSAGES) {
    if (re.test(msg)) return msg.replace(re, out);
  }
  return msg;
}

// Sends one request to the backend and always returns { ok, message }
async function call(path, method, body) {
  try {
    const r = await fetch(API + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await r.json();
    let message = d.message;
    if (!message && !r.ok) message = typeof d.detail === "string" ? d.detail : "Invalid input";
    if (message) message = fmtText(localize(message));
    return { ...d, ok: r.ok && d.ok !== false, message };
  } catch {
    return { ok: false, message: "Server se connect nahi ho paya." };
  }
}

// Today's date as YYYY-MM-DD in local time (the format the backend expects)
function today() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function AddForm({ onDone, onClose, onError }) {
  const t = useT();
  const [f, setF] = useState({
    name: "", phone: "", birthday: "", plan_months: 1, start_date: today(),
    total_amount: 0, due_amount: 0,
  });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF({ ...f, [k]: v });
  // after the first Save click, every empty field gets a red border
  const bad = (k) => (tried && !String(f[k]).trim() ? " bad" : "");
  const missing = tried && Object.values(f).some((v) => !String(v).trim());

  async function submit(e) {
    e.preventDefault();
    setTried(true);
    if (Object.values(f).some((v) => !String(v).trim())) return;
    setBusy(true);
    const d = await call("/members", "POST", {
      ...f,
      plan_months: Number(f.plan_months),
      total_amount: Number(f.total_amount),
      due_amount: Number(f.due_amount),
    });
    setBusy(false);
    if (d.ok) onDone(d.message);
    else onError(d.message || "Error");
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" noValidate onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{t("add_member")}</h2>
        <div className="field-label">{t("f_name")}</div>
        <input className={"search" + bad("name")} value={f.name} onChange={(e) => set("name", e.target.value)} />
        <div className="field-label">{t("f_phone")}</div>
        <input className={"search" + bad("phone")} value={f.phone} onChange={(e) => set("phone", e.target.value)} />
        <div className="field-label">{t("f_birthday")}</div>
        <input className={"search" + bad("birthday")} type="date" value={f.birthday} onChange={(e) => set("birthday", e.target.value)} />
        <div className="field-label">{t("f_months")}</div>
        <input className={"search" + bad("plan_months")} type="number" min="1" value={f.plan_months} onChange={(e) => set("plan_months", e.target.value)} />
        <div className="field-label">{t("f_start")}</div>
        <input className={"search" + bad("start_date")} type="date" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} />
        <div className="field-label">{t("f_total")}</div>
        <input className={"search" + bad("total_amount")} type="number" min="0" value={f.total_amount} onChange={(e) => set("total_amount", e.target.value)} />
        <div className="field-label">{t("f_due")}</div>
        <input className={"search" + bad("due_amount")} type="number" min="0" value={f.due_amount} onChange={(e) => set("due_amount", e.target.value)} />
        {missing && <div className="login-err">{t("fill_all")}</div>}
        <button className="primary" disabled={busy}>{busy ? "..." : t("save")}</button>
        <button type="button" onClick={onClose}>{t("close")}</button>
      </form>
    </div>
  );
}

function Actions({ m, canRenew, startTab, onDone, onClose, onError }) {
  const t = useT();
  // Renew sirf Inactive list se, baaki lists me sirf Edit
  const tabs = canRenew ? ["renew", "edit"] : ["edit"];
  const [tab, setTab] = useState(startTab && tabs.includes(startTab) ? startTab : tabs[0]);
  const [months, setMonths] = useState(1);
  const [start, setStart] = useState(today());
  const [total, setTotal] = useState(0);
  const [due, setDue] = useState(0);
  const [field, setField] = useState("name");
  const [value, setValue] = useState("");
  const phone = encodeURIComponent(m.phone);

  async function run(path, method, body) {
    const d = await call(path, method, body);
    if (d.ok) onDone(d.message);
    else onError(d.message || "Error");
  }

  function submit(e) {
    e.preventDefault();
    if (tab === "renew") {
      run("/members/" + phone + "/renew", "POST", {
        name: m.name,
        months: Number(months),
        start_date: start,
        total_amount: Number(total),
        due_amount: Number(due),
      });
    } else if (field === "plan") {
      run("/members/" + phone + "/plan", "PUT", { months: Number(value) });
    } else {
      run("/members/" + phone, "PUT", { field, value });
    }
  }

 

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{m.name} · {m.phone}</h2>
        {tabs.length > 1 && (
          <div className="lang-switch">
            {tabs.map((k) => (
              <button type="button" key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
                {k === "renew" ? t("renew") : t("edit")}
              </button>
            ))}
          </div>
        )}

        {tab === "renew" && (
          <>
            <div className="field-label">{t("f_months")}</div>
            <input className="search" type="number" min="1" value={months} onChange={(e) => setMonths(e.target.value)} />
            <div className="field-label">{t("f_start")}</div>
            <input className="search" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            <div className="field-label">{t("f_total")}</div>
            <input className="search" type="number" min="0" value={total} onChange={(e) => setTotal(e.target.value)} />
            <div className="field-label">{t("f_due")}</div>
            <input className="search" type="number" min="0" value={due} onChange={(e) => setDue(e.target.value)} />
          </>
        )}

        {tab === "edit" && (
          <>
            <select className="search" value={field} onChange={(e) => { setField(e.target.value); setValue(""); }}>
              <option value="name">{t("f_name")}</option>
              <option value="phone">{t("f_phone")}</option>
              <option value="birthday">{t("f_birthday")}</option>
              <option value="plan">{t("change_plan")}</option>
            </select>
            <input
              className="search"
              type={field === "birthday" ? "date" : field === "plan" ? "number" : "text"}
              min={field === "plan" ? "1" : undefined}
              placeholder={field === "plan" ? t("f_months") : t("f_value")}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </>
        )}

        <button className="primary">{t("save")}</button>
        <button type="button" onClick={onClose}>{t("close")}</button>
      </form>
    </div>
  );
}

function PayForm({ m, onDone, onClose, onError }) {
  const t = useT();
  const [total, setTotal] = useState(m.total);
  const [due, setDue] = useState(m.due);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (String(total).trim() === "" || String(due).trim() === "") {
      onError(t("fill_all"));
      return;
    }
    setBusy(true);
    const d = await call("/members/" + encodeURIComponent(m.phone) + "/payment", "PUT", {
      total: Number(total),
      due: Number(due),
    });
    setBusy(false);
    if (d.ok) onDone(d.message);
    else onError(d.message || "Error");
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" noValidate onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{m.name} · {m.phone}</h2>
        <div className="field-label">{t("f_total")}</div>
        <input className="search" type="number" min="0" value={total} onChange={(e) => setTotal(e.target.value)} />
        <div className="field-label">{t("f_due")}</div>
        <input className="search" type="number" min="0" value={due} onChange={(e) => setDue(e.target.value)} />
        <button className="primary" disabled={busy}>{busy ? "..." : t("save")}</button>
        <button type="button" onClick={onClose}>{t("close")}</button>
      </form>
    </div>
  );
}

function Details({ m, canRenew, onEdit, onDone, onClose, onError }) {
  const t = useT();
  const [d, setD] = useState(null);
  const phone = encodeURIComponent(m.phone);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch(API + "/members/" + phone);
        const j = await r.json();
        if (!alive) return;
        if (r.ok) setD(j);
        else onError(j.detail || "Error");
      } catch {
        if (alive) onError("Server se connect nahi ho paya.");
      }
    })();
    return () => { alive = false; };
  }, [phone]);

  async function remove() {
    if (!window.confirm(t("confirm_delete"))) return;
    const res = await call("/members/" + phone, "DELETE");
    if (res.ok) onDone(res.message);
    else onError(res.message || "Error");
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{m.name}</h2>
        {!d ? (
          <div>...</div>
        ) : (
          <div className="details-list">
            <div className="d-row"><span>{t("f_phone")}</span><span>{d.phone}</span></div>
            <div className="d-row"><span>{t("f_birthday")}</span><span>{fmtText(d.birthday)}</span></div>
            <div className="d-row"><span>{t("f_months")}</span><span>{d.plan_months}</span></div>
            <div className="d-row"><span>{t("f_start")}</span><span>{fmtText(d.start_date)}</span></div>
            <div className="d-row"><span>{t("row_ends")}</span><span>{fmtText(d.end_date)}</span></div>
            <div className="d-row"><span>{t("f_total")}</span><span>₹{d.total}</span></div>
            <div className="d-row">
              <span>{t("f_due")}</span>
              <span style={d.due > 0 ? { color: "#f87171", fontWeight: 700 } : undefined}>₹{d.due}</span>
            </div>
            <div className="d-row"><span>Status</span><span className={"tag " + statusOf(d)}>{statusOf(d)}</span></div>
          </div>
        )}
        <div className="details-foot">
          {canRenew && <button type="button" className="primary" onClick={() => onEdit("renew")}>{t("renew")}</button>}
          <button type="button" className="primary" onClick={() => onEdit("edit")}>✏️ {t("edit")}</button>
          <button type="button" className="trash" title={t("del")} onClick={remove}>🗑️</button>
        </div>
        <button type="button" onClick={onClose}>{t("close")}</button>
      </div>
    </div>
  );
}

  

 const BOXES = [
  { key: "total", title: "Total", url: "/members?status=total" },
  { key: "active", title: "Active", url: "/members?status=active" },
  { key: "inactive", title: "Inactive", url: "/members?status=inactive" },
  { key: "expiring", title: "Expire Soon (7 din)", url: "/members/expiring" },
  { key: "birthday", title: "Birthday Soon (7 din)", url: "/members/birthdays" },
  { key: "due", title: "Due Payment", url: "/members/dues" },
];

const ICONS = { total: "👥", active: "✅", inactive: "⏸️", expiring: "⏰", birthday: "🎂", due: "💰" };


// Sliding gym photos with the gym name on top
const GYM_PHOTOS = ["/gym/1.jpg", "/gym/2.jpg", "/gym/3.jpg",  "/gym/4.jpg"];

function Hero() {
  // the list is doubled so the slide can loop without a gap
  const loop = [...GYM_PHOTOS, ...GYM_PHOTOS];
  return (
    <div className="hero">
      <div className="hero-track">
        {loop.map((src, i) => (
          <img key={i} src={src} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        ))}
      </div>
      <div className="hero-text">
        <h1>POWER HOUSE GYM</h1>
        <p>Train hard. Stay strong.</p>
      </div>
    </div>
  );
}

// Number 0 se chadhta he; data aane tak shimmer patti dikhti he
function CountUp({ value }) {
  const [n, setN] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (typeof value !== "number") return;
    const step = Math.max(1, Math.ceil(Math.abs(value - from.current) / 20));
    const id = setInterval(() => {
      const cur = from.current;
      const next = cur < value ? Math.min(value, cur + step) : Math.max(value, cur - step);
      from.current = next;
      setN(next);
      if (next === value) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [value]);
  if (typeof value !== "number") return <span className="shimmer" />;
  return <>{n}</>;
}

 function Main() {
  const [data, setData] = useState({});
  const [view, setView] = useState("home");
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [popup, setPopup] = useState(null);
  const [modal, setModal] = useState(null);
  const t = useT();
  const [loggedIn, setLoggedIn] = useState(!!getToken());
  const [showSettings, setShowSettings] = useState(false);

  function logout() {
    setToken(null);
    setLoggedIn(false);
    setShowSettings(false);
  }

  async function load() {
    try {
      const out = {};
      for (const b of BOXES) {
        const r = await fetch(API + b.url);
        out[b.key] = await r.json();
      }
      setData(out);
      setError("");
    } catch {
      setError("Server se connect nahi ho paya. Backend (uvicorn) chal raha he?");
    }
  }
  useEffect(() => { if (loggedIn) load(); }, [loggedIn]);

  function finished(text) {
    setModal(null);
    setPopup({ type: "ok", text });
    load();
  }

  const box = BOXES.find((b) => b.key === view);
  const list = (data[view] || []).filter((m) =>
    (m.name + " " + m.phone).toLowerCase().includes(q.toLowerCase())
  );
  if (!loggedIn) return <Login onLogin={() => setLoggedIn(true)} />;
  return (
    <div className="wrap">
      <div className="top">
       {view !== "home" && <h1>Power House Gym</h1>}
       {view === "home" && (
         <div className="top-btns">
  <button className="plus" title={t("new_member")} onClick={() => setModal({ type: "add" })}>+</button>
  <button className="plus" title={t("settings")} onClick={() => setShowSettings(true)}>⚙</button>
</div>
        )}
      </div>
      {error && <div className="err">{error}</div>}
      {showSettings && <Settings onClose={() => setShowSettings(false)} onOk={finished} onLogout={logout} />}

      {view === "home" && (
        <>
       <Hero/>
        <div className="grid">
          {BOXES.map((b) => (
             <button key={b.key} className={"box" + (b.key === "due" ? " due" : "") + (b.key === "due" && data.due && data.due.length > 0 ? " alert" : "")} onClick={() => { setView(b.key); setQ(""); }}>
              <div className="icon">{ICONS[b.key]}</div>
              <div className="n"><CountUp value={data[b.key] ? data[b.key].length : undefined} /></div>
             <div className="t">{t("box_" + b.key, b.title)}</div>
            </button>
          ))}
          <button className="box ai" onClick={() => setView("ai")}>
            <div className="ai-title">{t("ai_chat")}</div>
          </button>
        </div>
        </>
       )}

      {view === "ai" && (
        <div className="panel">
          <button className="back" onClick={() => setView("home")}> {t("back")} </button>
          <h2>{t("ai_chat")}</h2>
          <div> <Chat onChanged={load} /> </div>
        </div>
      )}

          {box && (
        <div className="panel">
          <button className="back" onClick={() => setView("home")}>{t("back")}</button>
          <h2>{t("box_" + box.key, box.title)} ({list.length})</h2>
          <input className="search" placeholder={t("search_ph")} value={q} onChange={(e) => setQ(e.target.value)} />
          {list.length === 0 && <div>{t("no_member")}</div>}
          {list.map((m) =>
            view === "due" ? (
              <div className="row" key={m.phone}>
                <div>
                  {m.name}
                  <small>{m.phone} · {t("f_total")}: ₹{m.total} · {t("f_due")}: ₹{m.due}</small>
                </div>
                <div className="right">
                  <button className="mini" title={t("f_due")} onClick={() => setModal({ type: "pay", m })}>+</button>
                </div>
              </div>
            ) : (
              <div className="row" key={m.phone}>
                <div>
                  {m.name}
                  <small>{m.phone} · {t("row_ends")}: {fmtText(m.end_date)} · {t("row_bday")}: {fmtText(m.birthday)}</small>
                </div>
                <div className="right">
                  <span className={"tag " + statusOf(m)}>{statusOf(m)}</span>
                  <button className="mini" title="Details" onClick={() => setModal({ type: "view", m })}>👁️</button>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {modal && modal.type === "add" && <AddForm onDone={finished} onClose={() => setModal(null)} onError={(t) => setPopup({ type: "err", text: t })} />}
      {modal && modal.type === "view" && <Details m={modal.m} canRenew={view === "inactive"} onEdit={(tab) => setModal({ type: "act", m: modal.m, tab })} onDone={finished} onClose={() => setModal(null)} onError={(t) => setPopup({ type: "err", text: t })} />}
      {modal && modal.type === "act" && <Actions m={modal.m} startTab={modal.tab} canRenew={view === "inactive"} onDone={finished} onClose={() => setModal(null)} onError={(t) => setPopup({ type: "err", text: t })} />}
      {modal && modal.type === "pay" && <PayForm m={modal.m} onDone={finished} onClose={() => setModal(null)} onError={(t) => setPopup({ type: "err", text: t })} />}
        {popup && (
        <div className="overlay top" onClick={() => setPopup(null)}>
          <div className={"pop " + popup.type} onClick={(e) => e.stopPropagation()}>
            <div className="pop-icon">{popup.type === "ok" ? "✅" : "⚠️"}</div>
            <div className="pop-text">{popup.text}</div>
            <button onClick={() => setPopup(null)}>{t("ok_btn")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [lang, setLangState] = useState(() => {
    try { return localStorage.getItem("gym_lang") || "en"; } catch { return "en"; }
  });
  function setLang(l) {
    setLangState(l);
    try { localStorage.setItem("gym_lang", l); } catch { /* ignore */ }
  }
  return (
    <LangCtx.Provider value={{ lang, setLang }}>
      <Main />
    </LangCtx.Provider>
  );
}