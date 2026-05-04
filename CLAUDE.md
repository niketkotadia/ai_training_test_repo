# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Factory Inventory Management System Demo — full-stack application with Vue 3 frontend, Python FastAPI backend, and in-memory mock data (no database).

## Commands

**Backend** (from `server/`):
```bash
uv run python main.py          # Start server on :8001; API docs at :8001/docs
```

**Frontend** (from `client/`):
```bash
npm install && npm run dev     # Start dev server on :3000
npm run build                  # Production build → client/dist/
```

**Tests** (from `tests/`):
```bash
uv run pytest backend/ -v                        # All backend tests
uv run pytest backend/test_inventory.py -v       # Single test file
uv run pytest backend/ -k "test_function_name"   # Single test by name
```

**macOS/Linux only:** `./scripts/start.sh` / `./scripts/stop.sh` start/stop both servers together.

## Architecture

### Data Flow
```
Vue view → useFilters() composable → api.js (axios) → FastAPI endpoint → in-memory filter → Pydantic model → JSON response → computed() in view
```

### Filter System
Four filters — Time Period, Warehouse, Category, Order Status — are module-level `ref()`s in `client/src/composables/useFilters.js`, making them singletons shared across all views. They are passed as query params to every API call. On the backend, `server/main.py` applies them via list comprehensions directly in each endpoint handler.

- Time Period supports both `2025-01` (month) and `Q1-2025` (quarter) formats
- Inventory endpoints do **not** support month filtering — inventory data has no time dimension

### Backend (`server/`)
- `main.py`: All FastAPI routes (15+ endpoints), Pydantic models, and filtering logic in one file
- `mock_data.py`: Loads all JSON files at import time into module-level variables — never mutate these, always filter onto a copy
- Data files in `server/data/`: `inventory.json`, `orders.json` (151KB), `demand_forecasts.json`, `backlog_items.json`, `spending.json`, `transactions.json`, `purchase_orders.json`

### Frontend (`client/src/`)
- `api.js`: Central axios client used by all views; base URL hardcoded to `http://localhost:8001/api`
- `views/`: Page-level components (Dashboard, Inventory, Orders, Demand, Spending, Reports, Backlog) — each manages its own loading/error state with `ref(loading)` + `try/catch/finally`
- `composables/`: `useFilters.js` (shared filter state), `useAuth.js`, `useI18n.js`
- `App.vue`: Global layout and design system styles
- `src/locales/en.js` and `ja.js`: All UI strings go through `useI18n()`

### Testing (`tests/backend/`)
- Uses FastAPI `TestClient` via the `client` fixture in `conftest.py`
- `pytest.ini` sets `testpaths = backend` — run pytest from the `tests/` directory
- Use the **backend-api-test** skill when writing or modifying tests here

## Key Constraints

- **Comments**: Always document non-obvious logic changes with comments


- **No persistence**: Server restart reloads all data from JSON files
- **Pydantic sync**: When changing JSON data structure, update the corresponding Pydantic model in `main.py` or fields will be silently dropped
- **v-for keys**: Always use semantic unique keys (`sku`, `id`, `month`) — never array index
- **Date safety**: Validate before calling `.getMonth()` — some order records have null dates
- **Revenue targets in demo data**: $800K/month (single-month view), $9.6M YTD (all months)

## Tool Usage Rules

### Subagents
- **vue-expert**: MANDATORY for creating or significantly modifying any `.vue` file
- **code-reviewer**: Use after writing significant code
- **backend-api-test** skill: Use when writing/modifying tests in `tests/backend/`

### MCP Tools
- **Always use GitHub MCP tools** (`mcp__github__*`) for all GitHub operations (exception: local-only branches can use `git checkout -b`)
- **Always use Playwright MCP tools** (`mcp__playwright__*`) for browser testing against `:3000` / `:8001`

### Custom Commands
`.claude/commands/`: `/start`, `/stop`, `/test`, `/optimize`, `/demo-branch`, `/reset-branch`

## Design System
- Colors: Slate/gray (`#0f172a`, `#64748b`, `#e2e8f0`); status colors green/blue/yellow/red
- Charts: Custom SVG — no chart library dependency
- No emojis in UI
