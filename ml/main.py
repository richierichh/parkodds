"""Read the offline payment model's evaluation report without loading training tools."""

import json
from pathlib import Path

REPORT = Path(__file__).with_name("payment-results.json")


def app(environ, start_response):
    headers = [("Content-Type", "application/json")]
    if environ["PATH_INFO"] != "/status":
        start_response("404 Not Found", headers)
        return [b'{}']
    if environ["REQUEST_METHOD"] != "GET":
        start_response("405 Method Not Allowed", headers + [("Allow", "GET")])
        return [b'{}']
    try:
        report = json.loads(REPORT.read_text(encoding="utf-8"))
        rounds = report["rounds"]
        tiers = len(report["counts_by_tier"])
        if type(rounds) is not int or rounds < 1 or tiers < 2:
            raise ValueError("Invalid model report")
    except (OSError, ValueError, KeyError, TypeError):
        start_response("503 Service Unavailable", headers)
        return [b'{"status":"unavailable"}']
    start_response("200 OK", headers)
    return [json.dumps({"rounds": rounds, "tiers": tiers}).encode()]
