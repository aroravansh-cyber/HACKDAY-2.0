# FundPilot

**Your Money. Your Goals. Smarter Decisions.**

FundPilot is a one-time financial planning simulator. You enter income, expenses, savings and goals; a Flask backend returns a personalised allocation plan, shown with charts.

- No login, no database, no tracking of financial data. Inputs live only in memory for one request and are never logged or stored. The browser keeps only display preferences (theme, text size, currency).
- The recommendation engine is **rule-based** (plain arithmetic and explicit rules). It is not machine learning and the app does not claim otherwise. It needs no API key.
- Educational guidance only, not personalised financial advice. No investment returns are promised.

## Money Stories (HackDay 2.0, FIN02)

`frontend/story.html` adds four short branching stories (surplus income, urgent expense, seasonal dip, fake-offer fraud). Each decision changes savings, debt, interest and inflation month by month, ends with a debrief that compares your choices with a smarter path, and shows every example rate used. It runs fully in the browser (`story-data.js` content, `story-engine.js` simulation, `story.js` UI); nothing is stored or sent. Educational simulation only.

## Project structure

```
FundPilot/
├── frontend/
│   ├── index.html  calculator.html  settings.html
│   ├── css/style.css
│   ├── js/  config.js  common.js  script.js  calculator.js  settings.js
│   └── assets/  images/ (logo, hero)  icons/ (favicon)
├── backend/
│   ├── app.py              Flask app factory, CORS, error handlers
│   ├── routes.py           GET /api/health, POST /api/analyze
│   ├── recommendation.py   validation + rule-based planner (no Flask code)
│   ├── requirements.txt
│   └── tests/test_recommendation.py
├── netlify.toml  .env.example  .gitignore  README.md
```

`common.js` (preferences, menu, icons) and `config.js` (API URL) are small shared files added to the suggested structure.

## How the frontend talks to the backend

Form -> JavaScript validation -> `fetch()` `POST {API_BASE_URL}/api/analyze` (JSON) -> `recommendation.analyze()` -> JSON -> results and Chart.js charts.
The API URL comes from `frontend/js/config.js` (local default `http://127.0.0.1:5000`). On Netlify that file is regenerated at build time from the `API_BASE_URL` environment variable.

## Run locally

Requires Python 3.10+.

```bash
# 1. Backend (terminal 1)
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py                    # http://127.0.0.1:5000

# 2. Frontend (terminal 2)
cd frontend
python -m http.server 5500       # open http://localhost:5500
```

If port 5000 is taken (macOS AirPlay uses it), run `PORT=5001 python app.py` and set `API_BASE_URL` in `frontend/js/config.js` to match.
The Chart.js, Lucide and font files load from CDNs, so you need internet access.

## Test the API

```bash
cd backend && python -m unittest discover -s tests -v     # 21 tests

curl http://127.0.0.1:5000/api/health

curl -X POST http://127.0.0.1:5000/api/analyze -H "Content-Type: application/json" -d '{
  "income": 25000, "fixed_expenses": 6000, "variable_expenses": 9000, "savings": 5000,
  "priority": "balanced", "currency": "INR",
  "goals": [{"name": "Travel", "target": 30000}]
}'
```

Request fields: `income`, `fixed_expenses`, `variable_expenses` (required, >= 0), `savings` (optional), `priority` (`balanced | emergency | savings | goals | spending`), `goals` (list of `{name, target?}`, max 10), `notes` (optional text), `currency` (`INR | USD | EUR | GBP`).
Invalid input returns HTTP 400 with `{"error": "...", "fields": {...}}`.

## How the plan is calculated

1. Total expenses = fixed + variable. Remaining = income - expenses. Essentials always come first.
2. Only a positive remainder is allocated; a deficit, break-even or zero income produces warnings and no allocation.
3. The remainder is split across four buckets (emergency fund, goals, savings and growth, flexible). Starting weights depend on the chosen priority, then shift with how many months of expenses your savings already cover, whether you listed goals, and keywords in your notes (debt, irregular income, dependents).
4. Caps stop over-funding: the emergency fund never exceeds the gap to a 6-month target, and no goal receives more than its target. Surplus from a cap moves to other buckets.
5. Amounts are rounded to whole paise so the buckets always add up to exactly the remaining money.

## Deploy

### Backend on Render
1. Push this repo to GitHub.
2. Render -> New -> **Web Service** -> connect the repo.
3. Settings: **Root Directory** `backend`, **Runtime** Python, **Build Command** `pip install -r requirements.txt`, **Start Command** `gunicorn app:app`.
4. Environment: `CORS_ORIGINS` = your Netlify URL (for example `https://your-site.netlify.app`, no trailing slash).
5. Deploy, then check `https://<your-service>.onrender.com/api/health`.

Free Render services sleep when idle, so the first request can take up to a minute. The app shows a notice while it waits.

### Frontend on Netlify
1. Netlify -> Add new site -> Import from GitHub. `netlify.toml` already sets the publish directory (`frontend`) and the build command.
2. Site settings -> Environment variables -> `API_BASE_URL` = your Render URL (no trailing slash).
3. Deploy. If you change `API_BASE_URL`, trigger a new deploy.
4. Copy the Netlify URL back into Render's `CORS_ORIGINS`.

Never commit API keys or passwords. This project needs none.
