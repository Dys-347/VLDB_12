#!/usr/bin/env python3
import argparse
import json
import os
import sys
import urllib.error
import urllib.request


MISSING = object()


def main():
    parser = argparse.ArgumentParser(description="Run backend API cases.")
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--cases", default="test-cases/backend-api/cases.json")
    parser.add_argument("--capture-dir", default="")
    args = parser.parse_args()

    with open(args.cases, "r", encoding="utf-8") as handle:
        cases = json.load(handle)

    if args.capture_dir:
        os.makedirs(args.capture_dir, exist_ok=True)

    token = ""
    failures = []
    for index, case in enumerate(cases, 1):
        try:
            response = request_case(args.base_url, case, token)
            assert_case(case, response)
            if case["id"] == "auth_login" or case.get("saveToken"):
                token = str(get_path(response, "data.token") or "")
            if args.capture_dir:
                capture(args.capture_dir, index, case["id"], response)
            print(f"PASS {case['id']} - {case.get('name', '')}")
        except Exception as exc:
            failures.append(f"{case['id']}: {exc}")
            print(f"FAIL {case['id']} - {exc}")

    if failures:
        print("\nFailures:")
        for failure in failures:
            print(f"- {failure}")
        return 1

    print(f"\n{len(cases)} API cases passed.")
    return 0


def request_case(base_url, case, token):
    url = base_url.rstrip("/") + case["path"]
    body = case.get("body")
    data = None
    headers = {"Accept": "application/json"}
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if case.get("auth"):
        if not token:
            raise AssertionError("auth token is missing")
        headers["Authorization"] = f"Bearer {token}"

    request = urllib.request.Request(url, data=data, headers=headers, method=case.get("method", "GET"))
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            raw = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8")
    if not raw:
        return {}
    return json.loads(raw)


def assert_case(case, response):
    expect = case.get("expect", {})
    if "code" in expect and response.get("code") != expect["code"]:
        raise AssertionError(f"expected code {expect['code']}, got {response.get('code')}")

    for path in expect.get("exists", []):
        if get_path(response, path) is MISSING:
            raise AssertionError(f"expected path to exist: {path}")

    for path, expected in expect.get("equals", {}).items():
        actual = get_path(response, path)
        if actual is MISSING:
            raise AssertionError(f"missing path: {path}")
        if actual != expected:
            raise AssertionError(f"{path} expected {expected!r}, got {actual!r}")

    for path, minimum in expect.get("min", {}).items():
        actual = get_path(response, path)
        if actual is MISSING:
            raise AssertionError(f"missing path: {path}")
        if float(actual) < float(minimum):
            raise AssertionError(f"{path} expected >= {minimum}, got {actual}")

    for path, expected_type in expect.get("types", {}).items():
        actual = get_path(response, path)
        if actual is MISSING:
            raise AssertionError(f"missing path: {path}")
        if expected_type == "list" and not isinstance(actual, list):
            raise AssertionError(f"{path} expected list, got {type(actual).__name__}")
        if expected_type == "dict" and not isinstance(actual, dict):
            raise AssertionError(f"{path} expected dict, got {type(actual).__name__}")
        if expected_type == "str" and not isinstance(actual, str):
            raise AssertionError(f"{path} expected str, got {type(actual).__name__}")
        if expected_type == "bool" and not isinstance(actual, bool):
            raise AssertionError(f"{path} expected bool, got {type(actual).__name__}")


def get_path(value, path):
    current = value
    for part in path.split("."):
        if isinstance(current, dict):
            if part not in current:
                return MISSING
            current = current[part]
            continue
        if isinstance(current, list) and part.isdigit():
            index = int(part)
            if index >= len(current):
                return MISSING
            current = current[index]
            continue
        return MISSING
    return current


def capture(capture_dir, index, case_id, response):
    path = os.path.join(capture_dir, f"{index:02d}_{case_id}.json")
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(sanitize(response), handle, ensure_ascii=False, indent=2)
        handle.write("\n")


def sanitize(value):
    if isinstance(value, dict):
        out = {}
        for key, item in value.items():
            lower = key.lower()
            if lower in {
                "token",
                "access_token",
                "authorization",
                "x-auth-token",
                "password",
                "mqtt_password",
                "mqttpassword",
                "agora_token",
                "agoratoken",
                "agora_app_id",
                "agoraappid",
                "app_certificate",
                "appcertificate",
            }:
                out[key] = "***"
            else:
                out[key] = sanitize(item)
        return out
    if isinstance(value, list):
        return [sanitize(item) for item in value]
    if isinstance(value, str) and value.count(".") == 2 and len(value) > 80:
        return "***"
    return value


if __name__ == "__main__":
    sys.exit(main())
