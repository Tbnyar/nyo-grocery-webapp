from flask import Flask, request, jsonify
from flask_cors import CORS
from sql_connection import get_sql_connection
import argparse
import json
import os
import subprocess
import sys
import time
import uuid

import products_dao
import orders_dao
import uom_dao
import members_dao

try:
    import tools_dao
except ImportError:
    from backend import tools_dao

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

try:
    from ml.recommender import predict_sales_days, recommend_items
except ImportError:
    from backend.ml.recommender import predict_sales_days, recommend_items

app = Flask(__name__)
CORS(app)

UPLOAD_FOLDER = os.path.join(BASE_DIR, '..', 'ui', 'images')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

_order_items_table_ready = False
MEMBER_DISCOUNT_RATE = 0.10


def with_db_connection(fn):
    conn = get_sql_connection()
    try:
        return fn(conn)
    finally:
        conn.close()


def json_cors(payload, status_code=200):
    response = jsonify(payload)
    response.status_code = status_code
    response.headers['Access-Control-Allow-Origin'] = '*'
    return response


def ensure_order_items_table(conn):
    global _order_items_table_ready
    if _order_items_table_ready:
        return
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS order_items_meta (
                id INT AUTO_INCREMENT PRIMARY KEY,
                order_id INT NOT NULL,
                product_id INT NULL,
                tool_id INT NULL,
                item_name VARCHAR(255) NOT NULL,
                quantity DOUBLE NOT NULL,
                unit_price DOUBLE NOT NULL,
                total_price DOUBLE NOT NULL,
                INDEX idx_order_id (order_id)
            )
            """
        )
        conn.commit()
        _order_items_table_ready = True
    finally:
        cursor.close()


def get_or_create_tool_fk_product_id(conn):
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT product_id FROM products WHERE name = %s LIMIT 1", ('Tool Item (FK)',))
        row = cursor.fetchone()
        if row:
            return int(row['product_id'])

        cursor.execute("SELECT product_id FROM products ORDER BY product_id ASC LIMIT 1")
        first_prod = cursor.fetchone()
        if first_prod:
            return int(first_prod['product_id'])

        cursor.execute("SELECT uom_id FROM uom ORDER BY uom_id ASC LIMIT 1")
        uom_row = cursor.fetchone()
        uom_id = int(uom_row['uom_id']) if uom_row else 1

        cursor.execute(
            "INSERT INTO products (name, uom_id, price_per_unit) VALUES (%s, %s, %s)",
            ('Tool Item (FK)', uom_id, 0)
        )
        conn.commit()
        return int(cursor.lastrowid)
    finally:
        cursor.close()


def get_valid_product_ids(conn):
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT product_id FROM products")
        return {int(r[0]) for r in cursor.fetchall()}
    finally:
        cursor.close()


def resolve_member_match(conn, customer_name, member_id=None):
    try:
        members = members_dao.get_all_members(conn) or []
    except Exception:
        return None

    target_name = (customer_name or '').strip().lower()
    target_id = None
    if member_id is not None and str(member_id).strip() != '':
        try:
            target_id = int(member_id)
        except (ValueError, TypeError):
            target_id = None

    for m in members:
        mid = m.get('member_id') or m.get('id')
        try:
            mid_int = int(mid) if mid is not None else None
        except (ValueError, TypeError):
            mid_int = None

        if target_id is not None and mid_int == target_id:
            return m

        if target_name:
            m_name = (m.get('name') or '').strip().lower()
            m_email = (m.get('email') or '').strip().lower()
            m_code = (m.get('member_code') or (f"NYO-M{mid_int:04d}" if mid_int else '')).strip().lower()
            if target_name in (m_name, m_email, m_code):
                return m
    return None


# ---------------- ML ENDPOINTS ----------------
@app.route('/predictSales', methods=['GET'])
def api_predict_sales():
    try:
        days = request.args.get('days', default=7, type=int)
        data = predict_sales_days(days=days)
        status = 503 if data.get('error') else 200
        return json_cors(data, status)
    except Exception as e:
        return json_cors({'error': str(e), 'forecast': []}, 500)


@app.route('/recommendItems', methods=['POST', 'OPTIONS'])
def api_recommend_items():
    if request.method == 'OPTIONS':
        response = jsonify({})
        response.status_code = 204
        response.headers['Access-Control-Allow-Origin'] = '*'
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
        response.headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
        return response
    try:
        body = request.get_json(silent=True) or {}
        items = body.get('items') or []
        limit = int(body.get('limit', 5))
        return json_cors(recommend_items(cart_items=items, limit=limit))
    except Exception as e:
        return json_cors({'error': str(e), 'recommendations': []}, 500)


@app.route('/mlStatus', methods=['GET'])
def api_ml_status():
    models_dir = os.path.join(BASE_DIR, 'ml', 'models')
    files = {}
    for name in ('sales_model.pkl', 'basket_rules.pkl'):
        path = os.path.join(models_dir, name)
        if os.path.exists(path):
            stat = os.stat(path)
            files[name] = {
                'exists': True,
                'size_bytes': stat.st_size,
                'trained_at': time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(stat.st_mtime)),
            }
        else:
            files[name] = {'exists': False, 'size_bytes': 0, 'trained_at': None}

    return json_cors({
        'forecast_algorithm': 'Ridge Regression',
        'recommendation_algorithm': 'Market Basket Co-occurrence',
        'models': files,
    })


@app.route('/retrainModels', methods=['POST', 'OPTIONS'])
def api_retrain_models():
    if request.method == 'OPTIONS':
        response = jsonify({})
        response.status_code = 204
        response.headers['Access-Control-Allow-Origin'] = '*'
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
        response.headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
        return response
    try:
        script_path = os.path.join(BASE_DIR, 'ml', 'train_models.py')
        result = subprocess.run(
            [sys.executable, script_path],
            cwd=BASE_DIR,
            capture_output=True,
            text=True,
            timeout=60
        )
        if result.returncode != 0:
            return json_cors({'error': result.stderr or result.stdout or 'Training failed'}, 500)
        return json_cors({'status': 'ok', 'message': (result.stdout or 'Retrained successfully').strip()})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


# ---------------- EXISTING GSMS ROUTES ----------------
@app.route('/getUOM', methods=['GET'])
def get_uom():
    data = with_db_connection(lambda conn: uom_dao.get_uoms(conn))
    return json_cors(data)


@app.route('/getProducts', methods=['GET'])
def get_products():
    data = with_db_connection(lambda conn: products_dao.get_all_products(conn))
    return json_cors(data)


@app.route('/uploadImage', methods=['POST'])
def upload_image():
    if 'image' not in request.files:
        return json_cors({'image_url': ''})
    file = request.files['image']
    if file.filename == '':
        return json_cors({'image_url': ''})

    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ['.jpg', '.jpeg', '.png', '.webp', '.gif']:
        ext = '.jpg'

    safe_name = uuid.uuid4().hex + ext
    save_path = os.path.join(UPLOAD_FOLDER, safe_name)
    file.save(save_path)

    return json_cors({'image_url': 'images/' + safe_name})


@app.route('/insertProduct', methods=['POST'])
def insert_product():
    try:
        request_payload = json.loads(request.form['data'])
        product_id = with_db_connection(lambda conn: products_dao.insert_new_product(conn, request_payload))
        return json_cors({'product_id': product_id})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/updateProduct', methods=['POST'])
def update_product():
    try:
        request_payload = json.loads(request.form['data'])
        product_id = with_db_connection(lambda conn: products_dao.update_product(conn, request_payload))
        return json_cors({'product_id': product_id})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/getAllOrders', methods=['GET'])
def get_all_orders():
    try:
        def fetch_orders_with_items(conn):
            orders = orders_dao.get_all_orders(conn)
            ensure_order_items_table(conn)

            order_ids = []
            for order in orders:
                oid = order.get('order_id') or order.get('id')
                if oid is not None:
                    order_ids.append(int(oid))

            meta_by_order = {}
            if order_ids:
                cursor = conn.cursor(dictionary=True)
                try:
                    placeholders = ','.join(['%s'] * len(order_ids))
                    cursor.execute(
                        f"""
                        SELECT order_id, product_id, tool_id, item_name, quantity, unit_price, total_price
                        FROM order_items_meta
                        WHERE order_id IN ({placeholders})
                        """,
                        tuple(order_ids)
                    )
                    for r in cursor.fetchall():
                        meta_by_order.setdefault(int(r['order_id']), []).append({
                            'product_id': r['product_id'],
                            'tool_id': r['tool_id'],
                            'product_name': r['item_name'],
                            'quantity': r['quantity'],
                            'price_per_unit': r['unit_price'],
                            'total_price': r['total_price'],
                        })
                finally:
                    cursor.close()

            for order in orders:
                oid = order.get('order_id') or order.get('id')
                if oid is not None and int(oid) in meta_by_order:
                    order['order_details'] = meta_by_order[int(oid)]

            return orders

        data = with_db_connection(fetch_orders_with_items)
        return json_cors(data)
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/getOrders', methods=['GET'])
def get_orders_alias():
    return get_all_orders()


@app.route('/getOrderDetails', methods=['GET'])
def get_order_details():
    try:
        order_id = request.args.get('order_id')
        if not order_id:
            return json_cors({'error': 'order_id is required'}, 400)

        def fetch_details(conn):
            ensure_order_items_table(conn)
            cursor = conn.cursor(dictionary=True)
            try:
                cursor.execute(
                    """
                    SELECT order_id, product_id, tool_id, item_name AS product_name,
                           quantity, unit_price AS price_per_unit, total_price
                    FROM order_items_meta
                    WHERE order_id = %s
                    ORDER BY id ASC
                    """,
                    (int(order_id),)
                )
                meta_rows = cursor.fetchall()
                if meta_rows:
                    return meta_rows

                cursor.execute(
                    """
                    SELECT od.order_id, od.product_id, od.quantity, od.total_price,
                           p.name AS product_name, p.price_per_unit
                    FROM order_details od
                    LEFT JOIN products p ON p.product_id = od.product_id
                    WHERE od.order_id = %s
                    """,
                    (int(order_id),)
                )
                return cursor.fetchall()
            finally:
                cursor.close()

        rows = with_db_connection(fetch_details)
        return json_cors(rows)
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/insertOrder', methods=['POST'])
def insert_order():
    try:
        raw_data = request.form.get('data')
        request_payload = json.loads(raw_data) if raw_data else (request.get_json(silent=True) or {})
        raw_details = request_payload.get('order_details') or []

        def save_order(conn):
            ensure_order_items_table(conn)
            valid_product_ids = get_valid_product_ids(conn)
            fallback_product_id = get_or_create_tool_fk_product_id(conn)

            prod_cur = conn.cursor(dictionary=True)
            try:
                prod_cur.execute("SELECT product_id, name, price_per_unit FROM products")
                product_map = {int(p['product_id']): p for p in prod_cur.fetchall()}
            finally:
                prod_cur.close()

            customer_name = (
                request_payload.get('customer_name')
                or request_payload.get('customerName')
                or ''
            ).strip()

            raw_member_id = request_payload.get('member_id')
            matched_member = resolve_member_match(conn, customer_name, raw_member_id)
            is_member = matched_member is not None

            try:
                member_id = int(matched_member.get('member_id') or matched_member.get('id')) if is_member else (
                    int(raw_member_id) if raw_member_id is not None and str(raw_member_id).strip() != '' else None
                )
            except (ValueError, TypeError):
                member_id = None

            dao_payload = dict(request_payload)
            dao_details = []
            subtotal_sum = 0.0

            for item in raw_details:
                is_tool = bool(item.get('is_tool') or item.get('tool_id'))
                qty = float(item.get('quantity') or 1)

                raw_pid = item.get('product_id')
                try:
                    pid_int = int(raw_pid) if raw_pid is not None and str(raw_pid).strip() != '' else None
                except (ValueError, TypeError):
                    pid_int = None

                db_prod = product_map.get(pid_int) if (not is_tool and pid_int is not None) else None
                unit_price = float(item.get('price_per_unit') or item.get('price') or 0)
                if unit_price <= 0 and db_prod:
                    unit_price = float(db_prod.get('price_per_unit') or 0)

                line_total = float(item.get('total_price') or 0)
                if line_total <= 0 and unit_price > 0:
                    line_total = unit_price * qty
                elif unit_price <= 0 and line_total > 0 and qty > 0:
                    unit_price = line_total / qty

                subtotal_sum += line_total

                fk_pid = fallback_product_id if (is_tool or pid_int is None or pid_int not in valid_product_ids) else pid_int
                dao_details.append({
                    'product_id': fk_pid,
                    'quantity': qty,
                    'total_price': line_total,
                })

            raw_total = request_payload.get('total')
            if raw_total is None or str(raw_total).strip() == '':
                raw_total = request_payload.get('grand_total')
            try:
                provided_total = float(raw_total) if raw_total is not None and str(raw_total).strip() != '' else None
            except (ValueError, TypeError):
                provided_total = None

            raw_discount = request_payload.get('discount')
            try:
                discount_amount = float(raw_discount) if raw_discount is not None and str(raw_discount).strip() != '' else None
            except (ValueError, TypeError):
                discount_amount = None

            if is_member:
                expected_discounted = round(subtotal_sum * (1.0 - MEMBER_DISCOUNT_RATE), 2)
                if provided_total is not None and provided_total < subtotal_sum:
                    discounted_total = provided_total
                elif subtotal_sum > 0:
                    discounted_total = expected_discounted
                else:
                    discounted_total = provided_total or 0.0
                if discount_amount is None or discount_amount <= 0:
                    discount_amount = max(0.0, round(subtotal_sum - discounted_total, 2))
            else:
                discounted_total = subtotal_sum
                discount_amount = 0.0

            dao_payload['member_id'] = member_id
            dao_payload['total'] = discounted_total
            dao_payload['grand_total'] = str(discounted_total)
            dao_payload['order_details'] = dao_details

            result = orders_dao.insert_order(conn, dao_payload)
            order_id = result.get('order_id') if isinstance(result, dict) else result

            if order_id:
                upd = conn.cursor()
                try:
                    upd.execute("SHOW COLUMNS FROM orders")
                    order_cols = {r[0] for r in upd.fetchall()}

                    updates = []
                    params = []
                    if 'total' in order_cols:
                        updates.append("total = %s")
                        params.append(discounted_total)
                    elif 'grand_total' in order_cols:
                        updates.append("grand_total = %s")
                        params.append(discounted_total)

                    if 'subtotal' in order_cols:
                        updates.append("subtotal = %s")
                        params.append(subtotal_sum)

                    if 'discount_amount' in order_cols:
                        updates.append("discount_amount = %s")
                        params.append(discount_amount)

                    if 'member_id' in order_cols and member_id is not None:
                        updates.append("member_id = %s")
                        params.append(member_id)

                    if updates:
                        params.append(int(order_id))
                        upd.execute(f"UPDATE orders SET {', '.join(updates)} WHERE order_id = %s", tuple(params))

                    ratio = (discounted_total / subtotal_sum) if subtotal_sum > 0 else 1.0

                    if raw_details:
                        upd.execute("DELETE FROM order_items_meta WHERE order_id = %s", (int(order_id),))
                        for item in raw_details:
                            is_tool = bool(item.get('is_tool') or item.get('tool_id'))
                            qty = float(item.get('quantity') or 1)

                            raw_pid = item.get('product_id')
                            try:
                                pid_int = int(raw_pid) if raw_pid is not None and str(raw_pid).strip() != '' else None
                            except (ValueError, TypeError):
                                pid_int = None

                            db_prod = product_map.get(pid_int) if (not is_tool and pid_int is not None) else None
                            unit_price = float(item.get('price_per_unit') or item.get('price') or 0)
                            if unit_price <= 0 and db_prod:
                                unit_price = float(db_prod.get('price_per_unit') or 0)

                            line_total = float(item.get('total_price') or 0)
                            if line_total <= 0 and unit_price > 0:
                                line_total = unit_price * qty
                            elif unit_price <= 0 and line_total > 0 and qty > 0:
                                unit_price = line_total / qty

                            disc_unit = round(unit_price * ratio, 2)
                            disc_line = round(line_total * ratio, 2)
                            item_name = (
                                item.get('name')
                                or item.get('product_name')
                                or (db_prod.get('name') if db_prod else '')
                                or 'Item'
                            ).strip()
                            tool_id = item.get('tool_id') if is_tool else None
                            prod_id = None if is_tool else pid_int

                            upd.execute(
                                """
                                INSERT INTO order_items_meta
                                    (order_id, product_id, tool_id, item_name, quantity, unit_price, total_price)
                                VALUES (%s, %s, %s, %s, %s, %s, %s)
                                """,
                                (int(order_id), prod_id, tool_id, item_name, qty, disc_unit, disc_line)
                            )

                        if abs(ratio - 1.0) > 1e-6:
                            upd.execute(
                                "UPDATE order_details SET total_price = ROUND(total_price * %s, 2) WHERE order_id = %s",
                                (ratio, int(order_id))
                            )

                    conn.commit()
                finally:
                    upd.close()

            return result

        result = with_db_connection(save_order)
        if isinstance(result, dict):
            return json_cors(result)
        return json_cors({'order_id': result})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/deleteProduct', methods=['POST'])
def delete_product():
    try:
        product_id = request.form['product_id']
        return_id = with_db_connection(lambda conn: products_dao.delete_product(conn, product_id))
        return json_cors({'product_id': return_id})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/deleteOrder', methods=['POST'])
def delete_order():
    try:
        order_id = request.form['order_id']
        def del_order(conn):
            ensure_order_items_table(conn)
            cur = conn.cursor()
            try:
                cur.execute("DELETE FROM order_items_meta WHERE order_id = %s", (int(order_id),))
                conn.commit()
            finally:
                cur.close()
            return orders_dao.delete_order(conn, order_id)
        deleted_id = with_db_connection(del_order)
        return json_cors({'order_id': deleted_id})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/registerMember', methods=['POST'])
def register_member():
    try:
        data = request.get_json(silent=True) or request.form
        full_name = (data.get('name') or data.get('full_name') or '').strip()
        email = (data.get('email') or '').strip()
        password = data.get('password') or ''
        phone = (data.get('phone') or '').strip()

        if not full_name or not email or len(password) < 4:
            return json_cors({'error': 'Name, email, and password (min 4 chars) are required.'}, 400)

        outcome = with_db_connection(
            lambda conn: members_dao.register_member(conn, full_name, email, password, phone)
        )
        if outcome.get('status') == 'password_mismatch':
            return json_cors({'error': 'This email is already registered with a different password.'}, 409)

        return json_cors(outcome)
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/loginMember', methods=['POST'])
def login_member():
    try:
        data = request.get_json(silent=True) or request.form
        email = (data.get('email') or '').strip()
        password = data.get('password') or ''

        if not email or not password:
            return json_cors({'error': 'Email and password are required.'}, 400)

        member = with_db_connection(lambda conn: members_dao.login_member(conn, email, password))
        if not member:
            return json_cors({'error': 'Invalid email or password.'}, 401)

        return json_cors({'status': 'login', 'member': member})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/getMembers', methods=['GET'])
def get_members():
    try:
        data = with_db_connection(lambda conn: members_dao.get_all_members(conn))
        return json_cors(data)
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/deleteMember', methods=['POST', 'OPTIONS'])
def delete_member():
    if request.method == 'OPTIONS':
        response = jsonify({})
        response.status_code = 204
        response.headers['Access-Control-Allow-Origin'] = '*'
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
        response.headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
        return response
    try:
        payload = request.get_json(silent=True) or request.form
        member_id = payload.get('member_id') or payload.get('id')
        if not member_id:
            return json_cors({'error': 'member_id is required.'}, 400)
        deleted_id = with_db_connection(lambda conn: members_dao.delete_member(conn, member_id))
        return json_cors({'status': 'deleted', 'member_id': deleted_id})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/getTools', methods=['GET'])
def get_tools():
    try:
        data = with_db_connection(lambda conn: tools_dao.get_all_tools(conn))
        return json_cors(data)
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/insertTool', methods=['POST'])
def insert_tool():
    try:
        raw_data = request.form.get('data')
        request_payload = json.loads(raw_data) if raw_data else (request.get_json(silent=True) or {})
        tool_id = with_db_connection(lambda conn: tools_dao.insert_tool(request_payload, conn))
        return json_cors({'tool_id': tool_id})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/updateTool', methods=['POST'])
def update_tool():
    try:
        raw_data = request.form.get('data')
        request_payload = json.loads(raw_data) if raw_data else (request.get_json(silent=True) or {})
        updated = with_db_connection(lambda conn: tools_dao.update_tool(request_payload, conn))
        return json_cors({'updated': updated})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


@app.route('/deleteTool', methods=['POST'])
def delete_tool():
    try:
        tool_id = request.form.get('tool_id') or (request.get_json(silent=True) or {}).get('tool_id')
        deleted = with_db_connection(lambda conn: tools_dao.delete_tool(tool_id, conn))
        return json_cors({'deleted': deleted})
    except Exception as e:
        return json_cors({'error': str(e)}, 500)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=5050)
    args = parser.parse_args()

    print(f"Starting Python Flask Server on http://{args.host}:{args.port}")
    app.run(host=args.host, port=args.port, debug=False)