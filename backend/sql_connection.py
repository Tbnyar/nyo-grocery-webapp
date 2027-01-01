import os
import mysql.connector


def get_sql_connection():
    """Return a NEW MySQL connection each call (prevents 'commands out of sync')."""
    host = os.environ.get("DB_HOST", "127.0.0.1")
    port = int(os.environ.get("DB_PORT", "3306"))
    user = os.environ.get("DB_USER", "root")
    password = os.environ.get("DB_PASSWORD", "12345678")
    database = os.environ.get("DB_NAME", "gs")
    ssl_ca = os.environ.get("DB_SSL_CA", "").strip()

    kwargs = {
        "host": host,
        "port": port,
        "user": user,
        "password": password,
        "database": database,
    }

    if ssl_ca:
        kwargs["ssl_ca"] = ssl_ca
        kwargs["ssl_verify_cert"] = True
    elif os.environ.get("DB_SSL_DISABLED", "").lower() in ("1", "true", "yes"):
        kwargs["ssl_disabled"] = True

    print("Opening mysql connection")
    return mysql.connector.connect(**kwargs)