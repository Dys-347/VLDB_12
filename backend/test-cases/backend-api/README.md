# Backend API Test Cases

This folder stores executable API cases and captured baselines for the current MVP backend.

## Run

```bash
./scripts/run-api-cases.sh
```

The wrapper builds the backend, starts it on a temporary port, runs the cases against the current MySQL/Redis/Docker environment, and stops the process.

## Capture Current Baseline

```bash
./scripts/run-api-cases.sh --capture
```

Captured responses are sanitized and written to:

`test-cases/backend-api/baselines/current`

The baseline is intentionally based on the real local integration environment, not on mocked data.
