import os
import re
import sqlite3
from flask import Flask, jsonify, render_template, request, send_from_directory

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("DB_PATH", os.path.join(BASE_DIR, "contacts.db"))
SCHEMA_PATH = os.path.join(BASE_DIR, "schema.sql")

app = Flask(__name__, template_folder="templates", static_folder="static")

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PHONE_RE = re.compile(r"^[+0-9()\s-]{5,25}$")


def get_db():
    db_dir = os.path.dirname(os.path.abspath(DB_PATH))
    if db_dir and not os.path.exists(db_dir):
        os.makedirs(db_dir, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_db() as conn:
        with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
            conn.executescript(f.read())
        count = conn.execute("SELECT COUNT(*) FROM contacts").fetchone()[0]
        if count == 0:
            seed = [
                ("Алексеев Дмитрий Сергеевич", "+7 (913) 555-01-12", "alekseev@example.com", "Коллега по разработке"),
                ("Борисова Анна Викторовна", "+7 (923) 444-18-90", "a.borisova@example.com", "Дизайнер интерфейсов"),
                ("Васильев Игорь Петрович", "+7 (905) 333-77-41", "igor.v@example.com", "Руководитель проекта"),
                ("Громова Елена Олеговна", "+7 (913) 888-22-15", "gromova@example.com", "HR-менеджер"),
                ("Козлов Максим Андреевич", "+7 (952) 111-64-09", "m.kozlov@example.com", "Системный администратор"),
                ("Смирнова Ольга Николаевна", "+7 (903) 777-39-82", "smirnova@example.com", "Бухгалтерия"),
            ]
            conn.executemany(
                "INSERT INTO contacts (full_name, phone, email, notes) VALUES (?, ?, ?, ?)",
                seed,
            )
        conn.commit()


def validate_contact(payload):
    if not isinstance(payload, dict):
        return None, "Некорректный формат JSON"
    full_name = str(payload.get("full_name", "")).strip()
    phone = str(payload.get("phone", "")).strip()
    email = str(payload.get("email", "")).strip()
    notes = str(payload.get("notes", "")).strip()

    if not full_name:
        return None, "Поле «ФИО / Имя» обязательно для заполнения"
    if len(full_name) > 120:
        return None, "Имя не должно превышать 120 символов"
    if not phone or not PHONE_RE.match(phone):
        return None, "Укажите корректный номер телефона (5–25 символов: цифры, +, -, скобки)"
    if email and not EMAIL_RE.match(email):
        return None, "Укажите корректный адрес электронной почты"
    if len(notes) > 500:
        return None, "Заметка не должна превышать 500 символов"

    return {
        "full_name": full_name,
        "phone": phone,
        "email": email,
        "notes": notes,
    }, None


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/service_worker.js")
def service_worker():
    resp = send_from_directory(app.static_folder, "service_worker.js")
    resp.headers["Service-Worker-Allowed"] = "/"
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.route("/manifest.json")
def manifest():
    return send_from_directory(app.static_folder, "manifest.json")


@app.route("/api/contacts", methods=["GET"])
def list_contacts():
    q = request.args.get("q", "").strip()
    letter = request.args.get("letter", "").strip()

    sql = "SELECT id, full_name, phone, email, notes, created_at, updated_at FROM contacts"
    conditions = []
    params = []

    if q:
        conditions.append("(full_name LIKE ? OR phone LIKE ? OR email LIKE ? OR notes LIKE ?)")
        like_q = f"%{q}%"
        params.extend([like_q, like_q, like_q, like_q])

    if letter:
        conditions.append("UPPER(SUBSTR(TRIM(full_name), 1, 1)) = UPPER(?)")
        params.append(letter)

    if conditions:
        sql += " WHERE " + " AND ".join(conditions)

    sql += " ORDER BY full_name COLLATE NOCASE ASC"

    with get_db() as conn:
        rows = conn.execute(sql, params).fetchall()
        items = [dict(r) for r in rows]

    return jsonify({"items": items, "total": len(items)})


@app.route("/api/contacts/<int:contact_id>", methods=["GET"])
def get_contact(contact_id):
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, full_name, phone, email, notes, created_at, updated_at FROM contacts WHERE id = ?",
            (contact_id,),
        ).fetchone()
    if not row:
        return jsonify({"error": "Контакт не найден"}), 404
    return jsonify(dict(row))


@app.route("/api/contacts", methods=["POST"])
def create_contact():
    data, err = validate_contact(request.get_json(silent=True))
    if err:
        return jsonify({"error": err}), 400

    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO contacts (full_name, phone, email, notes) VALUES (?, ?, ?, ?)",
            (data["full_name"], data["phone"], data["email"], data["notes"]),
        )
        conn.commit()
        row = conn.execute(
            "SELECT id, full_name, phone, email, notes, created_at, updated_at FROM contacts WHERE id = ?",
            (cur.lastrowid,),
        ).fetchone()

    return jsonify(dict(row)), 201


@app.route("/api/contacts/<int:contact_id>", methods=["PUT"])
def update_contact(contact_id):
    data, err = validate_contact(request.get_json(silent=True))
    if err:
        return jsonify({"error": err}), 400

    with get_db() as conn:
        cur = conn.execute(
            """UPDATE contacts
               SET full_name = ?, phone = ?, email = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
               WHERE id = ?""",
            (data["full_name"], data["phone"], data["email"], data["notes"], contact_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            return jsonify({"error": "Контакт не найден"}), 404
        row = conn.execute(
            "SELECT id, full_name, phone, email, notes, created_at, updated_at FROM contacts WHERE id = ?",
            (contact_id,),
        ).fetchone()

    return jsonify(dict(row))


@app.route("/api/contacts/<int:contact_id>", methods=["DELETE"])
def delete_contact(contact_id):
    with get_db() as conn:
        cur = conn.execute("DELETE FROM contacts WHERE id = ?", (contact_id,))
        conn.commit()
        if cur.rowcount == 0:
            return jsonify({"error": "Контакт не найден"}), 404
    return jsonify({"deleted": True, "id": contact_id})


init_db()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
