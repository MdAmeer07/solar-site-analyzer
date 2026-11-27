.PHONY: up down logs test lint smoke

up:
	docker compose up --build --wait

down:
	docker compose down

logs:
	docker compose logs -f

test:
	cd backend && python -m pytest -q
	cd frontend && npm test

lint:
	cd backend && ruff check . && ruff format --check .

smoke:
	python3 scripts/smoke_test.py
