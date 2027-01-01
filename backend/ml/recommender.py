import os
import pickle
from datetime import date, timedelta

MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")


def load_pickle(filename):
    path = os.path.join(MODELS_DIR, filename)
    if not os.path.exists(path):
        return None
    with open(path, "rb") as f:
        return pickle.load(f)


def predict_sales_days(days: int = 7):
    days = max(1, min(int(days), 30))
    artifact = load_pickle("sales_model.pkl")
    if not artifact:
        return {"error": "sales_model.pkl not found", "forecast": []}

    start_day = date.today() + timedelta(days=1)
    forecast = []

    if artifact.get("mode") == "ridge":
        model = artifact["model"]
        last_t = float(artifact["last_t"])
        for i in range(1, days + 1):
            pred = float(model.predict([[last_t + i]])[0])
            pred = max(0.0, round(pred, 2))
            forecast.append({
                "date": (start_day + timedelta(days=i - 1)).isoformat(),
                "predicted_revenue": pred,
            })
    else:
        base = float(artifact.get("base_revenue", 0.0))
        for i in range(1, days + 1):
            forecast.append({
                "date": (start_day + timedelta(days=i - 1)).isoformat(),
                "predicted_revenue": round(base, 2),
            })

    return {"days": days, "forecast": forecast}


def recommend_items(cart_items: list, limit: int = 5):
    artifact = load_pickle("basket_rules.pkl")
    if not artifact:
        return {"recommendations": []}

    rules = artifact.get("rules", {})
    popular = artifact.get("popular", [])
    cart_set = {str(x).strip() for x in (cart_items or []) if str(x).strip()}

    scores = {}
    for item in cart_set:
        for entry in rules.get(item, []):
            candidate = entry["item"]
            if candidate in cart_set:
                continue
            scores[candidate] = scores.get(candidate, 0.0) + float(entry["confidence"])

    if scores:
        ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)[:limit]
        return {
            "recommendations": [
                {"item": name, "score": round(score, 3), "reason": "Frequently bought together"}
                for name, score in ranked
            ]
        }

    fallback = [
        {"item": name, "score": 0.0, "reason": "Popular item"}
        for name, _ in popular
        if name not in cart_set
    ][:limit]
    return {"recommendations": fallback}