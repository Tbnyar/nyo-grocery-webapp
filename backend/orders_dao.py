from datetime import datetime
from sql_connection import get_sql_connection


def _get_table_columns(cursor, table_name):
    cursor.execute(f"SHOW COLUMNS FROM {table_name}")
    cols = set()
    for row in cursor.fetchall():
        if isinstance(row, dict):
            cols.add(row.get("Field"))
        else:
            cols.add(row[0])
    return cols


def insert_order(connection, order):
    cursor = connection.cursor(dictionary=True)
    try:
        customer_name = (order.get('customer_name') or 'Guest').strip()
        member_id = order.get('member_id')
        member_email = (order.get('member_email') or '').strip().lower()
        details = order.get('order_details') or []

        # Verify member in MySQL members table safely
        verified_member_id = None
        try:
            member_cols = _get_table_columns(cursor, "members")
            pk_col = "member_id" if "member_id" in member_cols else ("id" if "id" in member_cols else None)

            if pk_col and member_id not in (None, '', 'null', 'None'):
                try:
                    mid_int = int(member_id)
                    cursor.execute(f"SELECT {pk_col} AS mid FROM members WHERE {pk_col} = %s", (mid_int,))
                    row = cursor.fetchone()
                    if row:
                        verified_member_id = row['mid']
                except (ValueError, TypeError):
                    pass

            if verified_member_id is None and pk_col and member_email and "email" in member_cols:
                cursor.execute(f"SELECT {pk_col} AS mid FROM members WHERE LOWER(email) = %s LIMIT 1", (member_email,))
                row = cursor.fetchone()
                if row:
                    verified_member_id = row['mid']

            if verified_member_id is None and pk_col and customer_name:
                name_col = "name" if "name" in member_cols else ("full_name" if "full_name" in member_cols else None)
                if name_col:
                    cursor.execute(
                        f"SELECT {pk_col} AS mid FROM members WHERE LOWER(TRIM({name_col})) = LOWER(TRIM(%s)) LIMIT 1",
                        (customer_name,)
                    )
                    row = cursor.fetchone()
                    if row:
                        verified_member_id = row['mid']
        except Exception:
            verified_member_id = None

        # Recalculate subtotal from DB product prices
        subtotal = 0.0
        prepared_items = []
        seen_keys = set()

        for item in details:
            raw_pid = item.get('product_id')
            if raw_pid in (None, ''):
                continue
            try:
                product_id = int(raw_pid)
            except (ValueError, TypeError):
                continue

            qty = float(item.get('quantity') or 0)
            if qty <= 0:
                continue

            cursor.execute("SELECT price_per_unit FROM products WHERE product_id = %s", (product_id,))
            prod = cursor.fetchone()
            if prod and prod.get('price_per_unit') is not None:
                unit_price = float(prod['price_per_unit'])
            else:
                unit_price = float(item.get('total_price', 0)) / max(qty, 1.0)

            line_total = round(unit_price * qty, 2)

            dedupe_key = (product_id, qty, line_total)
            if dedupe_key in seen_keys and len(details) > 1:
                continue
            seen_keys.add(dedupe_key)

            subtotal += line_total
            prepared_items.append([product_id, qty, line_total])

        subtotal = round(subtotal, 2)
        discount_amount = round(subtotal * 0.10, 2) if verified_member_id else 0.0
        total = round(max(0.0, subtotal - discount_amount), 2)

        order_cols = _get_table_columns(cursor, "orders")
        insert_cols = ["customer_name"]
        insert_vals = [customer_name]

        if "member_id" in order_cols:
            insert_cols.append("member_id")
            insert_vals.append(verified_member_id)

        if "total" in order_cols:
            insert_cols.append("total")
            insert_vals.append(total)
        elif "grand_total" in order_cols:
            insert_cols.append("grand_total")
            insert_vals.append(total)

        if "subtotal" in order_cols:
            insert_cols.append("subtotal")
            insert_vals.append(subtotal)

        if "discount_amount" in order_cols:
            insert_cols.append("discount_amount")
            insert_vals.append(discount_amount)

        if "datetime" in order_cols:
            insert_cols.append("datetime")
            insert_vals.append(datetime.now())

        placeholders = ", ".join(["%s"] * len(insert_cols))
        order_query = f"INSERT INTO orders ({', '.join(insert_cols)}) VALUES ({placeholders})"
        cursor.execute(order_query, tuple(insert_vals))
        order_id = cursor.lastrowid

        if prepared_items:
            detail_cols = _get_table_columns(cursor, "order_details")
            if "total_price" in detail_cols:
                order_details_query = (
                    "INSERT INTO order_details (order_id, product_id, quantity, total_price) "
                    "VALUES (%s, %s, %s, %s)"
                )
                rows_to_insert = [[order_id] + item for item in prepared_items]
            else:
                order_details_query = (
                    "INSERT INTO order_details (order_id, product_id, quantity) "
                    "VALUES (%s, %s, %s)"
                )
                rows_to_insert = [[order_id, item[0], item[1]] for item in prepared_items]
            cursor.executemany(order_details_query, rows_to_insert)

        connection.commit()
        return {
            'order_id': order_id,
            'member_id': verified_member_id,
            'subtotal': subtotal,
            'discount_amount': discount_amount,
            'total': total,
        }
    finally:
        cursor.close()


def get_order_details(connection, order_id):
    cursor = connection.cursor()
    try:
        query = (
            "SELECT order_details.order_id, order_details.quantity, "
            "order_details.total_price, products.name, products.price_per_unit "
            "FROM order_details LEFT JOIN products ON "
            "order_details.product_id = products.product_id "
            "WHERE order_details.order_id = %s"
        )
        cursor.execute(query, (order_id,))
        rows = cursor.fetchall()
        records = []
        for (oid, quantity, total_price, product_name, price_per_unit) in rows:
            records.append({
                'order_id': oid,
                'quantity': quantity,
                'total_price': total_price,
                'product_name': product_name,
                'price_per_unit': price_per_unit,
            })
        return records
    finally:
        cursor.close()


def get_all_orders(connection):
    cursor = connection.cursor(dictionary=True)
    try:
        cursor.execute("SELECT * FROM orders ORDER BY order_id ASC")
        rows = cursor.fetchall()
    finally:
        cursor.close()

    response = []
    for row in rows:
        oid = row.get('order_id')
        response.append({
            'order_id': oid,
            'customer_name': row.get('customer_name'),
            'member_id': row.get('member_id'),
            'total': float(row.get('total') if row.get('total') is not None else (row.get('grand_total') or 0)),
            'subtotal': float(row.get('subtotal') or 0),
            'discount_amount': float(row.get('discount_amount') or 0),
            'datetime': row.get('datetime'),
        })

    for record in response:
        record['order_details'] = get_order_details(connection, record['order_id'])

    return response


def delete_order(connection, order_id):
    cursor = connection.cursor()
    try:
        cursor.execute("DELETE FROM order_details WHERE order_id = %s", (order_id,))
        cursor.execute("DELETE FROM orders WHERE order_id = %s", (order_id,))
        connection.commit()
        return order_id
    finally:
        cursor.close()


if __name__ == '__main__':
    connection = get_sql_connection()
    print(get_all_orders(connection))