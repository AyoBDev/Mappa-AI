"""FastAPI dependencies shared by the routes."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from datetime import datetime

from fastapi import Request

from app.config import Settings
from app.db import get_connection


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_now(request: Request) -> datetime:
    return request.app.state.clock()


def get_db(request: Request) -> Iterator[sqlite3.Connection]:
    """One connection per request, closed afterwards."""
    connection = get_connection(request.app.state.settings.db_path)
    try:
        yield connection
    finally:
        connection.close()
