# FundPilot

**Your Money. Your Goals. Smarter Decisions.**

🔗 **Live demo:** [fund-pilot.netlify.app](https://fund-pilot.netlify.app/)
🏆 **Ranked 146th among 778+ teams** in a national hackathon (HackDay 2.0)

FundPilot helps people with limited financial literacy understand money. It has two parts:

- **Planner:** enter income, expenses, savings and goals to get a personalised allocation plan with charts.
- **Money Stories:** make everyday money choices in four short simulations and see what interest, inflation and missed payments do over a year. Built for problem statement **FIN02: Story-Based Money-Choice Simulator**.

> **Educational use only.** FundPilot is not financial advice. All rates and amounts in the stories are examples, and no investment returns are promised.

## Contents

- [Features](#features)
- [Money Stories](#money-stories)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [API Reference](#api-reference)
- [Planner Logic](#planner-logic)
- [Deployment](#deployment)
- [Team](#team)

## Features

- **Private by design:** no login, database or tracking. Planner inputs are used for one request and are never logged or stored. The browser keeps only display preferences.
- **Transparent:** the planner uses plain arithmetic and explicit rules. It is not machine learning and needs no API key.
- **Accessible:** light and dark themes, three text sizes, and four currencies (INR, USD, EUR, GBP).

## Money Stories

Open `stories.html`, or choose **Stories** in the menu. Each story has three decisions, then runs 12 months forward.

| Story | Theme | What it shows |
|---|---|---|
| The Bonus | Surplus income | Clearing a 36% card beats saving at 6% |
| The Broken Laptop | Urgent expense | An emergency fund keeps a surprise from becoming debt |
| The Slow Season | Seasonal dip | Planning for low-income months |
| The Missed EMI | Interest, inflation and default | The cost of late fees and penalty interest |

Each story ends with a debrief: interest earned and paid, late fees, buying power lost to inflation, a net-worth chart (nominal and in today's money), your result compared with all possible paths, and key lessons.

**Example rates:** savings 6%, inflation 5%, card 36%, loans 14–18% a year. Stories run entirely in the browser.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript, Chart.js, Lucide icons |
| Backend | Python 3.10+, Flask, Gunicorn |
| Hosting | Netlify (frontend), Render (backend) |
| Testing | Python `unittest` (21 planner tests) |

## Architecture

**Planner**

```
Form → JS validation → POST /api/analyze → recommendation.analyze() → JSON → charts
```

The API URL is set in `frontend/js/config.js`. On Netlify, this file is generated at build time from `API_BASE_URL`.

**Money Stories**

`stories.js` holds the story content and a deterministic month-by-month simulation. `stories-ui.js` draws the screens. To add a story, add one object to the `STORIES` array.

## Project Structure

```
FundPilot/
├── frontend/
│   ├── index.html
│   ├── calculator.html
│   ├── stories.html
│   ├── settings.html
│   ├── css/style.css
│   ├── js/
│   │   ├── config.js        # API URL
│   │   ├── common.js        # preferences, menu, icons
│   │   ├── script.js
│   │   ├── calculator.js
│   │   ├── settings.js
│   │   ├── stories.js       # simulation engine and content
│   │   └── stories-ui.js    # story interface
│   └── assets/
│       ├── images/
│       └── icons/
├── backend/
│   ├── app.py               # app factory, CORS, error handlers
│   ├── routes.py            # API routes
│   ├── recommendation.py    # validation and planner rules
│   ├── requirements.txt
│   └── tests/test_recommendation.py
├── docs/USER_STORIES.md
├── netlify.toml
├── .env.example
├── .gitignore
└── README.md
```

## Getting Started

**Requirements:** Python 3.10+ and an internet connection (Chart.js, Lucide and fonts load from CDNs).

**1. Start the backend**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py                    # http://127.0.0.1:5000
```

**2. Start the frontend** (in a second terminal, from the project root)

```bash
cd frontend
python -m http.server 5500       # http://localhost:5500
```

If port 5000 is busy, run `PORT=5001 python app.py` and update `API_BASE_URL` in `frontend/js/config.js`. Money Stories works without the backend.

**3. Run the tests**

```bash
cd backend
python -m unittest discover -s tests -v
```

## API Reference

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/analyze` | Generate an allocation plan |

**Example request**

```bash
curl -X POST http://127.0.0.1:5000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "income": 25000,
    "fixed_expenses": 6000,
    "variable_expenses": 9000,
    "savings": 5000,
    "priority": "balanced",
    "currency": "INR",
    "goals": [{"name": "Travel", "target": 30000}]
  }'
```

| Field | Required | Notes |
|---|---|---|
| `income` | Yes | Number, 0 or more |
| `fixed_expenses` | Yes | Number, 0 or more |
| `variable_expenses` | Yes | Number, 0 or more |
| `savings` | No | Number, 0 or more |
| `priority` | No | `balanced`, `emergency`, `savings`, `goals` or `spending` |
| `goals` | No | List of `{name, target?}`, maximum 10 |
| `notes` | No | Free text |
| `currency` | No | `INR`, `USD`, `EUR` or `GBP` |

Invalid input returns HTTP 400 with `{"error": "...", "fields": {...}}`.

## Planner Logic

1. Remaining money = income − (fixed + variable expenses).
2. Only a positive remainder is allocated. A deficit, break-even or zero income shows warnings instead.
3. The remainder is split into four buckets: emergency fund, goals, savings and growth, and flexible. Weights depend on your priority, existing savings cover, listed goals and note keywords (debt, irregular income, dependents).
4. The emergency fund is capped at the gap to a 6-month target, and each goal at its target. Surplus moves to other buckets.
5. Amounts are rounded to whole paise so the buckets add up exactly to the remaining money.

## Deployment

### Backend (Render)

1. Push the repository to GitHub.
2. In Render, create a **Web Service** and connect the repository.
3. Use these settings:
   - Root Directory: `backend`
   - Runtime: Python
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `gunicorn app:app`
4. Set `CORS_ORIGINS` to your Netlify URL, without a trailing slash.
5. Deploy and check `/api/health`.

> Free Render services sleep when idle, so the first request can take up to a minute. The app shows a notice while it waits.

### Frontend (Netlify)

1. Import the repository. `netlify.toml` sets the publish directory and build command.
2. Set `API_BASE_URL` to your Render URL, without a trailing slash.
3. Deploy. Redeploy whenever `API_BASE_URL` changes.
4. Make sure Render's `CORS_ORIGINS` matches the final Netlify URL.

## Team

| Name | Role |
|---|---|
| Vansh Arora | Backend Developer and Deployment |
| Kajal Verma | Frontend Developer and Testing |

---

Built for **HackDay 2.0**.
