import hashlib


def _hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def _columns(conn):
    cur = conn.cursor()
    cur.execute("SHOW COLUMNS FROM members")
    return {row[0] for row in cur.fetchall()}


def _format_member(row: dict) -> dict:
    mid = row.get("member_id")
    mid_int = int(mid) if mid is not None and str(mid).isdigit() else mid
    code = f"NYO-M{int(mid_int):04d}" if isinstance(mid_int, int) else ""
    pw_hash = row.get("password_hash") or row.get("password") or ""
    pw_plain = row.get("password_plain") or ""
    return {
        "member_id": mid_int,
        "member_code": code,
        "name": row.get("full_name") or row.get("name") or "",
        "full_name": row.get("full_name") or row.get("name") or "",
        "email": row.get("email") or "",
        "phone": row.get("phone") or "",
        "password": pw_plain,
        "password_plain": pw_plain,
        "password_hash": pw_hash,
    }


def register_member(conn, full_name: str, email: str, password: str, phone: str = "") -> dict:
    email_norm = email.strip().lower()
    pw_hash = _hash_password(password)
    cols = _columns(conn)

    cur = conn.cursor(dictionary=True)
    cur.execute("SELECT * FROM members WHERE LOWER(email) = %s LIMIT 1", (email_norm,))
    existing = cur.fetchone()

    if existing:
        stored_pw = existing.get("password_hash") or existing.get("password") or ""
        if stored_pw and stored_pw not in (pw_hash, password):
            return {"status": "password_mismatch", "member": _format_member(existing)}

        upd = conn.cursor()
        sets = []
        params = []
        if "full_name" in cols and full_name:
            sets.append("full_name = %s")
            params.append(full_name)
        elif "name" in cols and full_name:
            sets.append("name = %s")
            params.append(full_name)
        if "phone" in cols:
            sets.append("phone = %s")
            params.append(phone)
        if "password_plain" in cols and password:
            sets.append("password_plain = %s")
            params.append(password)
        if "last_login_at" in cols:
            sets.append("last_login_at = NOW()")
        if sets:
            params.append(existing["member_id"])
            upd.execute(f"UPDATE members SET {', '.join(sets)} WHERE member_id = %s", tuple(params))
            conn.commit()

        cur.execute("SELECT * FROM members WHERE member_id = %s LIMIT 1", (existing["member_id"],))
        fresh = cur.fetchone() or existing
        return {"status": "existing", "member": _format_member(fresh)}

    name_col = "full_name" if "full_name" in cols else "name"
    pw_col = "password_hash" if "password_hash" in cols else "password"

    insert_cols = [name_col, "email"]
    insert_vals = [full_name, email_norm]
    if pw_col in cols:
        insert_cols.append(pw_col)
        insert_vals.append(pw_hash)
    if "password_plain" in cols:
        insert_cols.append("password_plain")
        insert_vals.append(password)
    if "phone" in cols:
        insert_cols.append("phone")
        insert_vals.append(phone)
    if "last_login_at" in cols:
        insert_cols.append("last_login_at")

    placeholders = ", ".join(["NOW()" if c == "last_login_at" else "%s" for c in insert_cols])
    actual_vals = [v for c, v in zip(insert_cols, insert_vals) if c != "last_login_at"]

    ins = conn.cursor()
    ins.execute(
        f"INSERT INTO members ({', '.join(insert_cols)}) VALUES ({placeholders})",
        tuple(actual_vals),
    )
    conn.commit()

    new_id = ins.lastrowid
    cur.execute("SELECT * FROM members WHERE member_id = %s LIMIT 1", (new_id,))
    row = cur.fetchone() or {
        "member_id": new_id,
        "full_name": full_name,
        "email": email_norm,
        "phone": phone,
        "password_plain": password,
        "password_hash": pw_hash,
    }
    return {"status": "created", "member": _format_member(row)}


def login_member(conn, email: str, password: str):
    email_norm = email.strip().lower()
    pw_hash = _hash_password(password)
    cols = _columns(conn)

    cur = conn.cursor(dictionary=True)
    cur.execute("SELECT * FROM members WHERE LOWER(email) = %s LIMIT 1", (email_norm,))
    row = cur.fetchone()
    if not row:
        return None

    stored_pw = row.get("password_hash") or row.get("password") or ""
    if stored_pw not in (pw_hash, password):
        return None

    if "password_plain" in cols and not row.get("password_plain"):
        upd_pw = conn.cursor()
        upd_pw.execute(
            "UPDATE members SET password_plain = %s WHERE member_id = %s",
            (password, row["member_id"]),
        )
        conn.commit()
        row["password_plain"] = password

    if "last_login_at" in cols:
        upd = conn.cursor()
        upd.execute("UPDATE members SET last_login_at = NOW() WHERE member_id = %s", (row["member_id"],))
        conn.commit()

    return _format_member(row)


def get_all_members(conn) -> list:
    cur = conn.cursor(dictionary=True)
    cur.execute("SELECT * FROM members ORDER BY member_id ASC")
    rows = cur.fetchall()
    return [_format_member(r) for r in rows]


def delete_member(conn, member_id) -> int:
    mid = int(member_id)
    cur = conn.cursor()
    try:
        cur.execute("SHOW COLUMNS FROM orders")
        order_cols = {r[0] for r in cur.fetchall()}
        if "member_id" in order_cols:
            cur.execute("UPDATE orders SET member_id = NULL WHERE member_id = %s", (mid,))
        cur.execute("DELETE FROM members WHERE member_id = %s", (mid,))
        conn.commit()
        return mid
    finally:
        cur.close()