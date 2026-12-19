# FundPilot

**Your Money. Your Goals. Smarter Decisions.**

**Live demo: [fund-pilot.netlify.app](https://fund-pilot.netlify.app/)**

FundPilot helps people with limited financial literacy understand money. It has two parts:

1. **Planner**: enter income, expenses, savings and goals, and a Flask backend returns a personalised allocation plan with charts.
2. **Money Stories**: four short simulated stories where you make everyday money choices and see what interest, inflation and missed payments do to you over a year. *(Hackathon problem statement FIN02: Story-Based Money-Choice Simulator.)*

> **Educational use only.** FundPilot is not personalised financial advice. All rates and amounts in the stories are examples, and no investment returns are promised.

## Highlights

- **Private by design:** no login, no database, no tracking. Inputs live in memory for one request and are never logged or stored. The browser keeps only display preferences (theme, text size, currency).
- **Transparent:** the planner is rule-based (plain arithmetic and explicit rules). It is not machine learning and does not claim to be, and it needs no API key.
- **Accessible:** light and dark themes, three text sizes, and four currencies (INR, USD, EUR, GBP).

## Money Stories

Open `stories.html` (or **Stories** in the menu). Each story has three decisions, then the engine runs 12 months forward.

| Story | Theme | What it shows |
|---|---|---|
| The Bonus | Surplus income | Clearing a 36% card beats saving at 6% |
| The Broken Laptop | Urgent expense | How an emergency fund keeps a surprise from becoming debt |
| The Slow Season | Seasonal dip | Planning for low-income months |
| The Missed EMI | Interest, inflation and default | Late fees and penalty interest on a missed payment |

Every story ends with a short debrief: interest earned and paid, late fees, buying power lost to inflation, a net-worth chart (nominal and in today's money), where your result sits among all possible paths, and key lessons. The example rates are listed on every screen (savings 6%, inflation 5%, card 36%, loans 14% to 18% a year). Everything runs in the browser with no backend.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript, Chart.js, Lucide icons |
| Backend | Python 3.10+, Flask, Gunicorn |
| Hosting | Netlify (frontend), Render (backend) |
| Tests | Python `unittest` (21 tests for the planner) |

## Project structure

```
FundPilot/
├── frontend/
│   ├── index.html  calculator.html  stories.html  settings.html
│   ├── css/style.css
│   ├── js/  config.js  common.js  script.js  calculator.js  settings.js
│   │        stories.js (simulation engine + story content)  stories-ui.js (interface)
│   └── assets/  images/ (logo, hero)  icons/ (favicon)
├── backend/
│   ├── app.py              Flask app factory, CORS, error handlers
│   ├── routes.py           GET /api/health, POST /api/analyze
│   ├── recommendation.py   validation + rule-based planner (no Flask code)
│   ├── requirements.txt
│   └── tests/test_recommendation.py
├── docs/USER_STORIES.md
├── netlify.toml  .env.example  .gitignore  README.md
```

`common.js` (preferences, menu, icons) and `config.js` (API URL) are small shared files added to the suggested structure.

## How it works

**Planner:** Form -> JavaScript validation -> `fetch()` `POST {API_BASE_URL}/api/analyze` (JSON) -> `recommendation.analyze()` -> JSON -> results and Chart.js charts. The API URL comes from `frontend/js/config.js` (local default `http://127.0.0.1:5000`). On Netlify that file is regenerated at build time from the `API_BASE_URL` environment variable.

**Stories:** `stories.js` holds a deterministic month-by-month simulation (interest, inflation, late fees, shortfalls) and the story content. `stories-ui.js` draws the screens. Adding a story means adding one object to the `STORIES` array.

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

If port 5000 is taken (macOS AirPlay uses it), run `PORT=5001 python app.py` and set `API_BASE_URL` in `frontend/js/config.js` to match. Money Stories needs no backend. The Chart.js, Lucide and font files load from CDNs, so you need internet access.

## API

```bash
cd backend && python -m unittest discover -s tests -v     # 21 tests

curl http://127.0.0.1:5000/api/health

curl -X POST http://127.0.0.1:5000/api/analyze -H "Content-Type: application/json" -d '{
  "income": 25000, "fixed_expenses": 6000, "variable_expenses": 9000, "savings": 5000,
  "priority": "balanced", "currency": "INR",
  "goals": [{"name": "Travel", "target": 30000}]
}'
```

| Field | Required | Notes |
|---|---|---|
| `income`, `fixed_expenses`, `variable_expenses` | yes | numbers, >= 0 |
| `savings` | no | number, >= 0 |
| `priority` | no | `balanced`, `emergency`, `savings`, `goals` or `spending` |
| `goals` | no | list of `{name, target?}`, max 10 |
| `notes` | no | free text |
| `currency` | no | `INR`, `USD`, `EUR` or `GBP` |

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
4. Environment: `CORS_ORIGINS` = your Netlify URL (for example `https://fund-pilot.netlify.app`, no trailing slash).
5. Deploy, then check `https://<your-service>.onrender.com/api/health`.

Free Render services sleep when idle, so the first request can take up to a minute. The app shows a notice while it waits.

### Frontend on Netlify
1. Netlify -> Add new site -> Import from GitHub. `netlify.toml` already sets the publish directory (`frontend`) and the build command.
2. Site settings -> Environment variables -> `API_BASE_URL` = your Render URL (no trailing slash).
3. Deploy. If you change `API_BASE_URL`, trigger a new deploy.
4. Copy the Netlify URL back into Render's `CORS_ORIGINS`.

Never commit API keys or passwords. This project needs none.

## Team

| Name | Role |
|---|---|
| Vansh Arora | Backend Developer & Deployment |
| Kajal Verma | Frontend Developer & Testing |

Built for HACKDAY 2.0.