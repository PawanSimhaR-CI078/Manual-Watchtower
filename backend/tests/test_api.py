"""API contract tests via TestClient against a fresh migrated temp DB."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.database import get_db
from app.main import app
from app.security import reset_limiter

API = "/api/v1"


@pytest.fixture
def client(tmp_engine) -> Iterator[TestClient]:  # type: ignore[no-untyped-def]
    reset_limiter()

    def _get_db() -> Iterator[Session]:
        with Session(tmp_engine) as s:
            yield s

    app.dependency_overrides[get_db] = _get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _setup(
    client: TestClient, username: str = "owner", password: str = "correct-horse-battery"
) -> str:
    r = client.post(
        f"{API}/auth/setup",
        json={"username": username, "display_name": "Owner", "password": password},
    )
    assert r.status_code == 201, r.text
    return r.json()["csrf_token"]


def _setup_with_headers(client: TestClient) -> dict[str, str]:
    return {"X-CSRF-Token": _setup(client)}


def test_health_open(client: TestClient) -> None:
    r = client.get(f"{API}/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "version": "0.1.0"}


def test_status_reports_setup_required_then_authenticated(client: TestClient) -> None:
    assert client.get(f"{API}/auth/status").json() == {
        "setup_required": True,
        "authenticated": False,
        "user": None,
    }
    _setup(client)
    st = client.get(f"{API}/auth/status").json()
    assert st["setup_required"] is False and st["authenticated"] is True
    assert st["user"]["username"] == "owner"


def test_setup_cannot_run_twice_and_validates(client: TestClient) -> None:
    r = client.post(
        f"{API}/auth/setup",
        json={"username": "ab", "display_name": "X", "password": "correct-horse-battery"},
    )
    assert r.status_code == 422
    r = client.post(
        f"{API}/auth/setup", json={"username": "owner", "display_name": "X", "password": "short"}
    )
    assert r.status_code == 422
    _setup(client)
    r = client.post(
        f"{API}/auth/setup",
        json={"username": "other", "display_name": "X", "password": "correct-horse-battery"},
    )
    assert r.status_code == 409


def test_unauthenticated_requests_are_401(client: TestClient) -> None:
    for path in (
        f"{API}/attendance",
        f"{API}/expenses",
        f"{API}/settings",
        f"{API}/calendar?year=2026&month=12",
    ):
        assert client.get(path).status_code == 401, path


def test_login_logout_and_password_exposure(client: TestClient) -> None:
    csrf = _setup(client)
    client.post(f"{API}/auth/logout", headers={"X-CSRF-Token": csrf})
    assert client.get(f"{API}/auth/status").json()["authenticated"] is False
    r = client.post(f"{API}/auth/login", json={"username": "owner", "password": "wrong-password"})
    assert r.status_code == 401
    r = client.post(
        f"{API}/auth/login", json={"username": "owner", "password": "correct-horse-battery"}
    )
    assert r.status_code == 200
    csrf2 = r.json()["csrf_token"]
    assert "password" not in r.text
    r = client.post(f"{API}/settings", headers={"X-CSRF-Token": csrf2}, json={})
    assert r.status_code == 405
    # Mutating call without CSRF is rejected.
    r = client.patch(f"{API}/settings", json={"theme": "dark"})
    assert r.status_code == 403
    r = client.patch(f"{API}/settings", headers={"X-CSRF-Token": csrf2}, json={"theme": "dark"})
    assert r.status_code == 200 and r.json()["theme"] == "dark"


def test_login_rate_limited(client: TestClient) -> None:
    _setup(client)
    codes = [
        client.post(
            f"{API}/auth/login", json={"username": "owner", "password": "nope-nope-nope"}
        ).status_code
        for _ in range(6)
    ]
    assert codes[:5] == [401] * 5
    assert codes[5] == 429


def test_change_password_invalidates_session(client: TestClient) -> None:
    csrf = _setup(client)
    r = client.post(
        f"{API}/auth/change-password",
        headers={"X-CSRF-Token": csrf},
        json={"current_password": "wrong-password", "new_password": "a-new-long-password"},
    )
    assert r.status_code == 400
    r = client.post(
        f"{API}/auth/change-password",
        headers={"X-CSRF-Token": csrf},
        json={"current_password": "correct-horse-battery", "new_password": "a-new-long-password"},
    )
    assert r.status_code == 204
    assert client.get(f"{API}/auth/me").status_code == 401
    assert (
        client.post(
            f"{API}/auth/login", json={"username": "owner", "password": "a-new-long-password"}
        ).status_code
        == 200
    )


def test_settings_update_and_policy_confirmation(client: TestClient) -> None:
    csrf = _setup(client)
    h = {"X-CSRF-Token": csrf}
    s = client.get(f"{API}/settings").json()
    assert s["target_daily_seconds"] == 34200
    assert s["policy_status"] == "provisional"
    assert "credit_paid_leave" in s["leave_policy"]
    r = client.patch(f"{API}/settings", headers=h, json={"target_daily_seconds": 12345})
    assert r.status_code == 422
    r = client.patch(f"{API}/settings", headers=h, json={"target_daily_seconds": 33300})  # 9h 15m
    assert r.status_code == 200 and r.json()["target_daily_seconds"] == 33300
    for ok_target in (25200, 43200):  # 7h and 12h edges accepted
        assert (
            client.patch(
                f"{API}/settings", headers=h, json={"target_daily_seconds": ok_target}
            ).status_code
            == 200
        )
    assert (
        client.patch(f"{API}/settings", headers=h, json={"target_daily_seconds": 46800}).status_code
        == 422
    )
    # company expectation: defaults 9h / 09:00-18:00, editable, validated
    assert s["company_expected_daily_seconds"] == 32400
    assert s["work_window_start"] == "09:00" and s["work_window_end"] == "18:00"
    r = client.patch(
        f"{API}/settings",
        headers=h,
        json={
            "company_expected_daily_seconds": 33300,
            "work_window_start": "09:30",
            "work_window_end": "18:30",
        },
    )
    assert r.status_code == 200
    updated = r.json()
    assert updated["company_expected_daily_seconds"] == 33300
    assert updated["work_window_start"] == "09:30" and updated["work_window_end"] == "18:30"
    assert (
        client.patch(f"{API}/settings", headers=h, json={"work_window_start": "9:00"}).status_code
        == 422
    )
    assert (
        client.patch(f"{API}/settings", headers=h, json={"work_window_start": "19:00"}).status_code
        == 422
    )
    assert (
        client.patch(
            f"{API}/settings", headers=h, json={"company_expected_daily_seconds": 100}
        ).status_code
        == 422
    )
    r = client.patch(
        f"{API}/settings",
        headers=h,
        json={
            "target_daily_seconds": 36000,
            "calculation_basis": "TOTAL_SPAN",
            "default_currency": "usd",
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert (
        body["target_daily_seconds"] == 36000
        and body["default_currency"] == "USD"
        and body["policy_status"] == "provisional"
    )
    r = client.patch(
        f"{API}/settings",
        headers=h,
        json={"leave_policy": {"credit_paid_leave": True}, "confirm_policy": True},
    )
    assert r.status_code == 200
    assert (
        r.json()["policy_status"] == "confirmed"
        and r.json()["leave_policy"]["credit_paid_leave"] is True
    )


def test_attendance_crud_and_flags(client: TestClient) -> None:
    h = _setup_with_headers(client)
    statuses = client.get(f"{API}/attendance/statuses").json()
    assert len(statuses) == 7 and statuses[0]["status_code"] == "ATTENDANCE"
    body = {
        "log_date": "2026-12-01",
        "status_code": "ATTENDANCE",
        "floor_2_seconds": 3600,
        "floor_1_seconds": 600,
        "combined_floor_seconds": 4000,  # deliberate mismatch → flagged, not rewritten
        "break_outside_seconds": 300,
        "total_span_seconds": 4300,
    }
    r = client.post(f"{API}/attendance", headers=h, json=body)
    assert r.status_code == 201, r.text
    day = r.json()
    assert day["day_of_week"] == "Tue"
    assert day["flags"] == ["COMBINED_FLOOR_MISMATCH"]
    assert day["combined_floor_seconds"] == 4000  # preserved, not recalculated
    assert day["source_kind"] == "MANUAL"
    assert len(day["flags"]) == 1  # span = combined + break is consistent
    # duplicate date rejected
    assert client.post(f"{API}/attendance", headers=h, json=body).status_code == 409
    # invalid inputs
    bad = {**body, "log_date": "2026-13-40"}
    assert client.post(f"{API}/attendance", headers=h, json=bad).status_code == 422
    bad = {**body, "log_date": "2026-12-02", "floor_2_seconds": -1}
    assert client.post(f"{API}/attendance", headers=h, json=bad).status_code == 422
    bad = {**body, "log_date": "2026-12-02", "status_code": "NOPE"}
    assert client.post(f"{API}/attendance", headers=h, json=bad).status_code == 422
    # NL row: nulls stay null
    r = client.post(
        f"{API}/attendance", headers=h, json={"log_date": "2026-12-03", "status_code": "NOT_LOGGED"}
    )
    assert (
        r.status_code == 201
        and r.json()["floor_2_seconds"] is None
        and r.json()["combined_floor_display"] == "—"
    )
    # patch
    r = client.patch(
        f"{API}/attendance/2026-12-01",
        headers=h,
        json={"combined_floor_seconds": 4200, "total_span_seconds": 4500, "remarks": "fixed"},
    )
    assert r.status_code == 200 and r.json()["flags"] == []
    r = client.patch(f"{API}/attendance/2026-12-01", headers=h, json={"first_check_in": "9:00"})
    assert r.status_code == 422
    # list + filters
    lst = client.get(f"{API}/attendance?from=2026-12-01&to=2026-12-31").json()
    assert lst["total"] == 2 and lst["items"][0]["log_date"] == "2026-12-03"
    assert client.get(f"{API}/attendance?status_code=NOT_LOGGED").json()["total"] == 1
    # delete requires confirm
    assert client.delete(f"{API}/attendance/2026-12-03", headers=h).status_code == 422
    assert client.delete(f"{API}/attendance/2026-12-03?confirm=true", headers=h).status_code == 204
    assert client.get(f"{API}/attendance/2026-12-03").status_code == 404


def test_punches(client: TestClient) -> None:
    h = _setup_with_headers(client)
    client.post(
        f"{API}/attendance",
        headers=h,
        json={"log_date": "2026-12-01", "status_code": "ATTENDANCE", "floor_2_seconds": 3600},
    )
    r = client.post(
        f"{API}/attendance/2026-12-01/punches",
        headers=h,
        json={
            "zone_name": "Floor 2",
            "segment_type": "FLOOR_2",
            "punch_in_time": "09:00:00",
            "punch_out_time": "10:00:00",
        },
    )
    assert r.status_code == 201
    pid = r.json()["punch_id"]
    r = client.post(
        f"{API}/attendance/2026-12-01/punches", headers=h, json={"segment_type": "OTHER"}
    )
    assert r.status_code == 422
    r = client.post(
        f"{API}/attendance/2026-12-01/punches",
        headers=h,
        json={"segment_type": "OTHER", "is_missing_punch": True},
    )
    assert r.status_code == 201
    assert len(client.get(f"{API}/attendance/2026-12-01/punches").json()) == 2
    assert client.delete(f"{API}/attendance/punches/{pid}", headers=h).status_code == 204
    assert client.delete(f"{API}/attendance/punches/{pid}", headers=h).status_code == 404


def _seed_attendance(client: TestClient, h: dict[str, str]) -> None:
    rows = [
        {
            "log_date": "2026-12-01",
            "status_code": "ATTENDANCE",
            "floor_2_seconds": 36000,
            "combined_floor_seconds": 36000,
            "total_span_seconds": 37800,
        },
        {
            "log_date": "2026-12-02",
            "status_code": "ATTENDANCE",
            "floor_2_seconds": 32400,
            "combined_floor_seconds": 32400,
            "total_span_seconds": 33600,
        },
        {"log_date": "2026-12-03", "status_code": "PAID_LEAVE"},
        {"log_date": "2026-12-04", "status_code": "MISSING_PUNCH"},
        {"log_date": "2026-12-05", "status_code": "WEEKLY_OFF"},
        {"log_date": "2026-12-06", "status_code": "WEEKLY_OFF"},
        {"log_date": "2026-12-07", "status_code": "NOT_LOGGED"},
    ]
    for row in rows:
        r = client.post(f"{API}/attendance", headers=h, json=row)
        assert r.status_code == 201, r.text


def test_intelligence_summary_and_provisional_marker(client: TestClient) -> None:
    h = _setup_with_headers(client)
    _seed_attendance(client, h)
    r = client.get(
        f"{API}/intelligence/summary?period=month&anchor=2026-12-10&basis=COMBINED_FLOOR&target=34200"
    )
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["counted_days"] == 2
    assert s["total_seconds"] == 68400
    assert s["avg_seconds"] == 34200
    assert s["surplus_deficit_seconds"] == 0
    assert s["policy_status"] == "provisional"
    assert {e["status"] for e in s["excluded"]} == {
        "PAID_LEAVE",
        "MISSING_PUNCH",
        "WEEKLY_OFF",
        "NOT_LOGGED",
    }
    # Confirm policy: count paid leave credited as target + weekly off excluded, missing punch as 0.
    r = client.patch(
        f"{API}/settings",
        headers=h,
        json={
            "leave_policy": {
                "credit_paid_leave": True,
                "paid_leave_in_denominator": True,
                "count_missing_as_zero": True,
            },
            "confirm_policy": True,
        },
    )
    assert r.status_code == 200
    s2 = client.get(
        f"{API}/intelligence/summary?period=month&anchor=2026-12-10&basis=COMBINED_FLOOR&target=34200"
    ).json()
    # counted: 2 attendance + paid leave (34200) + missing punch (0) + not logged (0) = 5
    assert s2["counted_days"] == 5
    assert s2["total_seconds"] == 68400 + 34200
    assert s2["policy_status"] == "confirmed"
    # flexible targets: 8h 45m and 11h 15m accepted, 13h rejected
    assert (
        client.get(
            f"{API}/intelligence/summary?period=month&anchor=2026-12-10&basis=COMBINED_FLOOR&target=31500"
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"{API}/intelligence/summary?period=month&anchor=2026-12-10&basis=COMBINED_FLOOR&target=40500"
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"{API}/intelligence/summary?period=month&anchor=2026-12-10&basis=COMBINED_FLOOR&target=46800"
        ).status_code
        == 422
    )
    # invalid params
    assert client.get(f"{API}/intelligence/summary?basis=NOPE").status_code == 422
    assert client.get(f"{API}/intelligence/summary?target=99").status_code == 422
    assert client.get(f"{API}/intelligence/summary?period=decade").status_code == 422


def test_intelligence_series_leave_and_exit(client: TestClient) -> None:
    h = _setup_with_headers(client)
    _seed_attendance(client, h)
    ser = client.get(f"{API}/intelligence/series?period=month&anchor=2026-12-10").json()
    assert len(ser["points"]) == 7
    assert ser["status_distribution"]["WEEKLY_OFF"] == 2
    sim = client.post(
        f"{API}/intelligence/leave-simulation",
        json={"anchor": "2026-12-10", "leave_days": 1, "basis": "COMBINED_FLOOR", "target": 34200},
    )
    assert sim.status_code == 200, sim.text
    body = sim.json()
    assert body["remaining_working_days"] >= 1
    assert body["leave_days"] == 1
    assert body["assumptions"] and body["policy_status"] == "provisional"
    assert body["max_leave_possible"] >= 0
    ex = client.post(
        f"{API}/intelligence/exit-time",
        json={"check_in": "09:00:00", "target_seconds": 34200, "break_seconds": 1800},
    ).json()
    assert ex["exit_time"] == "19:00:00" and ex["crosses_midnight"] is False
    ex2 = client.post(
        f"{API}/intelligence/exit-time",
        json={"check_in": "22:00:00", "target_seconds": 10800, "break_seconds": 0},
    ).json()
    assert ex2["exit_time"] == "01:00:00" and ex2["crosses_midnight"] is True
    assert (
        client.post(
            f"{API}/intelligence/exit-time", json={"check_in": "25:00:00", "target_seconds": 3600}
        ).status_code
        == 422
    )


def test_expenses_categories_budgets_analytics_calendar(client: TestClient) -> None:
    h = _setup_with_headers(client)
    _seed_attendance(client, h)
    cats = client.get(f"{API}/categories").json()
    assert len(cats) == 8
    pm = client.get(f"{API}/payment-methods").json()
    assert len(pm) == 6
    food = next(c for c in cats if c["category_name"] == "Food and Dining")
    invest = next(c for c in cats if c["category_type"] == "SAVINGS_INVESTMENT")
    upi = next(m for m in pm if m["method_name"] == "UPI")
    e1 = client.post(
        f"{API}/expenses",
        headers=h,
        json={
            "expense_date": "2026-12-01",
            "category_id": food["category_id"],
            "payment_method_id": upi["payment_method_id"],
            "title": "Lunch",
            "amount_minor": 25050,
        },
    )
    assert e1.status_code == 201, e1.text
    assert e1.json()["category_name"] == "Food and Dining"
    e2 = client.post(
        f"{API}/expenses",
        headers=h,
        json={
            "expense_date": "2026-12-05",
            "category_id": food["category_id"],
            "payment_method_id": upi["payment_method_id"],
            "title": "Dinner",
            "amount_minor": 40000,
        },
    )
    assert e2.status_code == 201
    e3 = client.post(
        f"{API}/expenses",
        headers=h,
        json={
            "expense_date": "2026-12-05",
            "category_id": invest["category_id"],
            "payment_method_id": upi["payment_method_id"],
            "title": "SIP",
            "amount_minor": 500000,
        },
    )
    assert e3.status_code == 201
    assert (
        client.post(
            f"{API}/expenses",
            headers=h,
            json={
                "expense_date": "2026-12-01",
                "category_id": food["category_id"],
                "payment_method_id": upi["payment_method_id"],
                "title": "bad",
                "amount_minor": 0,
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"{API}/expenses",
            headers=h,
            json={
                "expense_date": "2026-12-01",
                "category_id": 999,
                "payment_method_id": upi["payment_method_id"],
                "title": "bad",
                "amount_minor": 1,
            },
        ).status_code
        == 422
    )
    lst = client.get(f"{API}/expenses?from=2026-12-01&to=2026-12-31").json()
    assert lst["total"] == 3
    assert client.get(f"{API}/expenses?q=lunch").json()["total"] == 1
    eid = e1.json()["expense_id"]
    assert (
        client.patch(
            f"{API}/expenses/{eid}",
            headers=h,
            json={
                "expense_date": "2026-12-01",
                "category_id": food["category_id"],
                "payment_method_id": upi["payment_method_id"],
                "title": "Lunch 2",
                "amount_minor": 30000,
            },
        ).json()["title"]
        == "Lunch 2"
    )
    # budgets
    r = client.put(
        f"{API}/budgets",
        headers=h,
        json={
            "category_id": food["category_id"],
            "budget_year": 2026,
            "budget_month": 12,
            "budget_amount_minor": 100000,
        },
    )
    assert r.status_code == 200
    b = client.get(f"{API}/budgets?year=2026&month=12").json()
    assert b["items"][0]["spent_minor"] == 70000
    assert b["items"][0]["remaining_minor"] == 30000
    assert b["items"][0]["over_budget"] is False
    r = client.put(
        f"{API}/budgets",
        headers=h,
        json={
            "category_id": food["category_id"],
            "budget_year": 2026,
            "budget_month": 12,
            "budget_amount_minor": 50000,
        },
    )
    assert client.get(f"{API}/budgets?year=2026&month=12").json()["items"][0]["over_budget"] is True
    assert (
        client.put(
            f"{API}/budgets",
            headers=h,
            json={
                "category_id": food["category_id"],
                "budget_year": 2026,
                "budget_month": 13,
                "budget_amount_minor": 1,
            },
        ).status_code
        == 422
    )
    bid = r.json()["budget_id"]
    assert client.delete(f"{API}/budgets/{bid}", headers=h).status_code == 204
    # analytics
    a = client.get(f"{API}/expenses/analytics?from=2026-12-01&to=2026-12-31").json()
    assert a["savings_investment_minor"] == 500000
    assert a["total_consumption_minor"] == 70000
    assert a["by_category"]["Food and Dining"] == 70000
    assert (
        a["by_payment_method"]["UPI"] == 70000
    )  # savings/investment excluded from consumption breakdown
    assert a["office_day_minor"] == 30000  # 12-01 is ATTENDANCE
    # 12-05 is WEEKLY_OFF → non-office
    assert a["non_office_day_minor"] == 40000
    # calendar
    cal = client.get(f"{API}/calendar?year=2026&month=12").json()
    assert len(cal["days"]) == 31 and cal["days"][0]["date"] == "2026-12-01"
    day1 = cal["days"][0]
    assert day1["attendance"]["log_date"] == "2026-12-01"
    day5 = cal["days"][4]
    assert day5["attendance"]["status"]["status_code"] == "WEEKLY_OFF"
    assert day5["expense"]["total_minor"] == 540000
    assert cal["total_expense_minor"] == 570000
    # delete expense requires confirm; category in use protected
    assert client.delete(f"{API}/expenses/{eid}", headers=h).status_code == 422
    assert client.delete(f"{API}/expenses/{eid}?confirm=true", headers=h).status_code == 204
    assert client.delete(f"{API}/categories/{food['category_id']}", headers=h).status_code == 409


def test_historical_import_preview_and_commit(client: TestClient, tmp_path: Path) -> None:
    h = _setup_with_headers(client)
    seed = {
        "dataset_name": "synthetic",
        "record_count": 2,
        "records": [
            {
                "date": "2026-11-02",
                "day": "Mon",
                "status": "Attendance",
                "floor_2_seconds": 3600,
                "floor_1_seconds": 60,
                "combined_floor_seconds": 3660,
                "break_outside_seconds": 120,
                "total_span_seconds": 3780,
                "source_durations": {
                    "floor_2": "1h 0m 0s",
                    "floor_1": "1m 0s",
                    "combined_floor_time": "1h 1m 0s",
                    "break_outside": "2m 0s",
                    "total_span": "1h 3m 0s",
                },
            },
            {
                "date": "2026-11-03",
                "day": "Tue",
                "status": "Not logged",
                "floor_2_seconds": None,
                "floor_1_seconds": None,
                "combined_floor_seconds": None,
                "break_outside_seconds": None,
                "total_span_seconds": None,
                "source_durations": {
                    "floor_2": "—",
                    "floor_1": "—",
                    "combined_floor_time": "—",
                    "break_outside": "—",
                    "total_span": "—",
                },
            },
        ],
    }
    path = tmp_path / "seed.json"
    path.write_text(__import__("json").dumps(seed, ensure_ascii=False), encoding="utf-8")
    r = client.post(
        f"{API}/imports/historical/preview",
        headers=h,
        files={"file": ("seed.txt", b"x", "text/plain")},
    )
    assert r.status_code == 422
    r = client.post(
        f"{API}/imports/historical/preview",
        headers=h,
        files={"file": ("seed.json", path.read_bytes(), "application/json")},
    )
    assert r.status_code == 200, r.text
    p = r.json()
    assert (p["total"], p["inserted"], p["errors"]) == (2, 2, [])
    assert p["file_hash"]
    r = client.post(
        f"{API}/imports/historical/commit",
        headers=h,
        json={"file_hash": p["file_hash"], "conflict_policy": "skip"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["inserted"] == 2
    r = client.post(
        f"{API}/imports/historical/commit", headers=h, json={"file_hash": p["file_hash"]}
    )
    assert r.json()["unchanged"] == 2
    hist = client.get(f"{API}/imports").json()
    assert len(hist) == 2 and hist[0]["import_status"] == "COMPLETED"
    # No invented punches for historical rows.
    assert client.get(f"{API}/attendance/2026-11-02/punches").json() == []
    day = client.get(f"{API}/attendance/2026-11-03").json()
    assert day["floor_2_seconds"] is None and day["source_kind"] == "HISTORICAL"
    assert (
        client.post(
            f"{API}/imports/historical/commit", headers=h, json={"file_hash": "../evil"}
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"{API}/imports/historical/commit", headers=h, json={"file_hash": "0" * 64}
        ).status_code
        == 409
    )


def test_inspector_read_only_and_redacts_secrets(client: TestClient) -> None:
    h = _setup_with_headers(client)
    tables = client.get(f"{API}/inspector/tables").json()
    names = {t["table"] for t in tables}
    assert {"users", "attendance_logs", "expenses", "category_budgets"} <= names
    assert "sqlite_master" not in names
    detail = client.get(f"{API}/inspector/tables/users").json()
    col_names = [c["name"] for c in detail["columns"]]
    assert "password_hash" not in col_names and "leave_policy_json" not in col_names
    assert "password_hash" in detail["hidden_columns"]
    rows = client.get(f"{API}/inspector/tables/users/rows").json()
    assert rows["total"] == 1
    assert "password_hash" not in rows["columns"]
    assert all(
        "password" not in " ".join(str(v).lower() for v in row.values())
        or row["username"] == "owner"
        for row in rows["items"]
    )
    assert client.get(f"{API}/inspector/tables/not_a_table").status_code == 404
    assert (
        client.get(
            f"{API}/inspector/tables/users/rows?filter_col=password_hash&filter_op=eq&filter_value=x"
        ).status_code
        == 422
    )
    assert (
        client.get(
            f"{API}/inspector/tables/users/rows?filter_col=username&filter_op=drop&filter_value=x"
        ).status_code
        == 422
    )
    assert (
        client.get(
            f"{API}/inspector/tables/users/rows?filter_col=username&filter_op=eq&filter_value=owner"
        ).json()["total"]
        == 1
    )
    assert (
        client.get(
            f"{API}/inspector/tables/users/rows?filter_col=username&filter_op=contains&filter_value=own"
        ).json()["total"]
        == 1
    )
    # Inspector is read-only: no mutation routes.
    assert client.post(f"{API}/inspector/tables/users", headers=h, json={}).status_code in (
        404,
        405,
    )


def test_maintenance_backup_and_info(client: TestClient) -> None:
    h = _setup_with_headers(client)
    info = client.get(f"{API}/maintenance/info").json()
    assert info["app"] == "Manual Watchtower" and info["database_size_bytes"] > 0
    r = client.post(f"{API}/maintenance/backups", headers=h)
    assert r.status_code == 201, r.text
    name = r.json()["filename"]
    backups = client.get(f"{API}/maintenance/backups").json()
    assert any(b["filename"] == name and b["integrity"] == "ok" for b in backups)
    v = client.post(f"{API}/maintenance/backups/{name}/verify", headers=h)
    assert v.status_code == 200 and v.json()["integrity"] == "ok"
    assert client.post(f"{API}/maintenance/backups/..%2Fevil.db/verify", headers=h).status_code in (
        404,
        422,
        405,
    )
    assert (
        client.post(
            f"{API}/maintenance/restore", headers=h, json={"filename": name, "confirm": "yes"}
        ).status_code
        == 422
    )
