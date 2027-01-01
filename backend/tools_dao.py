try:
    from sql_connection import get_sql_connection
except ImportError:
    from backend.sql_connection import get_sql_connection


def get_all_tools(connection=None):
    own_conn = False
    if connection is None:
        connection = get_sql_connection()
        own_conn = True
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT tool_id, name, tool_type, price, image_path "
            "FROM tools ORDER BY tool_id ASC"
        )
        rows = cursor.fetchall()
        return [
            {
                "id": r["tool_id"],
                "tool_id": r["tool_id"],
                "name": r["name"],
                "type": r["tool_type"],
                "price": float(r["price"]),
                "image": r["image_path"] or "",
            }
            for r in rows
        ]
    finally:
        if own_conn:
            connection.close()


def insert_tool(tool, connection=None):
    own_conn = False
    if connection is None:
        connection = get_sql_connection()
        own_conn = True
    try:
        cursor = connection.cursor()
        query = (
            "INSERT INTO tools (name, tool_type, price, image_path) "
            "VALUES (%s, %s, %s, %s)"
        )
        data = (
            str(tool["name"]).strip(),
            str(tool.get("tool_type") or "hand-tools").strip(),
            float(tool.get("price") or 0),
            str(tool.get("image_path") or "").strip(),
        )
        cursor.execute(query, data)
        connection.commit()
        return cursor.lastrowid
    finally:
        if own_conn:
            connection.close()


def update_tool(tool, connection=None):
    own_conn = False
    if connection is None:
        connection = get_sql_connection()
        own_conn = True
    try:
        cursor = connection.cursor()
        query = (
            "UPDATE tools SET name = %s, tool_type = %s, price = %s, image_path = %s "
            "WHERE tool_id = %s"
        )
        data = (
            str(tool["name"]).strip(),
            str(tool.get("tool_type") or "hand-tools").strip(),
            float(tool.get("price") or 0),
            str(tool.get("image_path") or "").strip(),
            int(tool["tool_id"]),
        )
        cursor.execute(query, data)
        connection.commit()
        return cursor.rowcount
    finally:
        if own_conn:
            connection.close()


def delete_tool(tool_id, connection=None):
    own_conn = False
    if connection is None:
        connection = get_sql_connection()
        own_conn = True
    try:
        cursor = connection.cursor()
        cursor.execute("DELETE FROM tools WHERE tool_id = %s", (int(tool_id),))
        connection.commit()
        return cursor.rowcount
    finally:
        if own_conn:
            connection.close()