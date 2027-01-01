import os
import pickle
from collections import defaultdict
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.join(BASE_DIR, "models")
os.makedirs(MODELS_DIR, exist_ok=True)


def train_sales_forecast(orders_df: pd.DataFrame):
    df = orders_df.copy()
    date_col = "order_date" if "order_date" in df.columns else "created_at"
    amt_col = "grand_total" if "grand_total" in df.columns else "total_price"

    df[date_col] = pd.to_datetime(df[date_col], errors="coerce")
    df[amt_col] = pd.to_numeric(df[amt_col], errors="coerce").fillna(0)
    df = df.dropna(subset=[date_col])

    daily = (
        df.groupby(df[date_col].dt.date)[amt_col]
        .sum()
        .reset_index()
        .rename(columns={date_col: "day", amt_col: "revenue"})
        .sort_values("day")
    )

    if len(daily) < 2:
        avg_val = float(daily["revenue"].mean()) if len(daily) == 1 else 0.0
        artifact = {"mode": "flat", "base_revenue": avg_val, "last_day": None}
    else:
        daily["t"] = np.arange(len(daily), dtype=float)
        X = daily[["t"]].values
        y = daily["revenue"].values
        model = Ridge(alpha=1.0)
        model.fit(X, y)
        artifact = {
            "mode": "ridge",
            "model": model,
            "last_t": float(daily["t"].iloc[-1]),
            "last_day": str(daily["day"].iloc[-1]),
            "avg_revenue": float(np.mean(y)),
        }

    out_path = os.path.join(MODELS_DIR, "sales_model.pkl")
    with open(out_path, "wb") as f:
        pickle.dump(artifact, f)
    return artifact


def train_frequently_bought_together(order_details_df: pd.DataFrame):
    baskets = defaultdict(set)
    item_counts = defaultdict(int)

    for _, row in order_details_df.iterrows():
        oid = row.get("order_id")
        key = str(row.get("item_key") or "").strip()
        if oid is None or not key:
            continue
        baskets[oid].add(key)

    pair_counts = defaultdict(lambda: defaultdict(int))
    for _, items in baskets.items():
        items_list = sorted(items)
        for a in items_list:
            item_counts[a] += 1
            for b in items_list:
                if a != b:
                    pair_counts[a][b] += 1

    rules = {}
    for a, neighbors in pair_counts.items():
        denom = max(item_counts[a], 1)
        scored = []
        for b, cnt in neighbors.items():
            confidence = cnt / denom
            scored.append({"item": b, "count": cnt, "confidence": round(confidence, 4)})
        scored.sort(key=lambda x: (x["confidence"], x["count"]), reverse=True)
        rules[a] = scored[:10]

    artifact = {
        "rules": rules,
        "popular": sorted(item_counts.items(), key=lambda x: x[1], reverse=True)[:15],
    }

    out_path = os.path.join(MODELS_DIR, "basket_rules.pkl")
    with open(out_path, "wb") as f:
        pickle.dump(artifact, f)
    return artifact


def try_load_from_mysql():
    try:
        from sql_connection import get_sql_connection
    except Exception:
        return None, None

    try:
        conn = get_sql_connection()
        orders_df = pd.read_sql("SELECT order_date, total_price AS grand_total FROM orders", conn)
        details_df = pd.read_sql(
            """
            SELECT od.order_id,
                   COALESCE(p.name, t.name, CONCAT('item:', od.product_id)) AS item_key
            FROM order_details od
            LEFT JOIN products p ON p.product_id = od.product_id
            LEFT JOIN tools t ON t.tool_id = od.product_id
            """,
            conn,
        )
        conn.close()
        if len(orders_df) > 0:
            return orders_df, details_df
    except Exception:
        pass
    return None, None


if __name__ == "__main__":
    orders_df, details_df = try_load_from_mysql()

    if orders_df is None or len(orders_df) == 0:
        orders_df = pd.DataFrame([
            {"order_date": "2026-12-24", "grand_total": 45000},
            {"order_date": "2026-12-25", "grand_total": 62000},
            {"order_date": "2026-12-26", "grand_total": 58000},
            {"order_date": "2026-12-27", "grand_total": 81000},
            {"order_date": "2026-12-28", "grand_total": 74000},
            {"order_date": "2026-12-29", "grand_total": 96000},
        ])

    if details_df is None or len(details_df) == 0:
        details_df = pd.DataFrame([
            {"order_id": 1, "item_key": "Milk"},
            {"order_id": 1, "item_key": "Eggs"},
            {"order_id": 2, "item_key": "Milk"},
            {"order_id": 2, "item_key": "Wholemeal Bread"},
            {"order_id": 3, "item_key": "Claw Hammer 16oz"},
            {"order_id": 3, "item_key": "Screwdriver Set (12pcs)"},
        ])

    train_sales_forecast(orders_df)
    train_frequently_bought_together(details_df)
    print("Saved sales_model.pkl and basket_rules.pkl successfully.")