"""FundPilot recommendation engine.

A transparent, rule-based planner. It does NOT use machine learning: every number
comes from plain arithmetic and the explicit rules below, so results are
reproducible and explainable.

Nothing here touches Flask, the network, the disk or any logging. Inputs are
processed in memory and returned; nothing is retained.
"""

import math
import re

MAX_AMOUNT = 1_000_000_000_000  # sanity ceiling for any single amount
MAX_GOALS = 10
PRIORITIES = {
    "balanced": "Balanced",
    "emergency": "Build an emergency fund first",
    "savings": "Maximise savings",
    "goals": "Reach my goals faster",
    "spending": "Reduce my spending",
}
CURRENCIES = {"INR": "\u20b9", "USD": "$", "EUR": "\u20ac", "GBP": "\u00a3"}

# Share of the surplus each bucket starts with, per user priority (sums to 100).
BASE_WEIGHTS = {
    "balanced": {"emergency": 35, "goals": 30, "savings": 20, "flexible": 15},
    "emergency": {"emergency": 55, "goals": 20, "savings": 15, "flexible": 10},
    "savings": {"emergency": 25, "goals": 15, "savings": 50, "flexible": 10},
    "goals": {"emergency": 25, "goals": 50, "savings": 15, "flexible": 10},
    "spending": {"emergency": 30, "goals": 25, "savings": 35, "flexible": 10},
}
BUCKETS = ("emergency", "goals", "savings", "flexible")
EMERGENCY_TARGET_MONTHS = 6
EMERGENCY_MIN_MONTHS = 3


class ValidationError(ValueError):
    """Raised for bad input. `errors` maps field name -> message."""

    def __init__(self, errors):
        super().__init__("Invalid input")
        self.errors = errors


# --------------------------------------------------------------------------- #
# Validation
# --------------------------------------------------------------------------- #
def _to_amount(value, field, errors, required=True, default=0.0):
    if value is None or (isinstance(value, str) and value.strip() == ""):
        if required:
            errors[field] = "This field is required."
        return default
    if isinstance(value, bool):
        errors[field] = "Enter a valid number."
        return default
    try:
        number = float(value)
    except (TypeError, ValueError):
        errors[field] = "Enter a valid number."
        return default
    if math.isnan(number) or math.isinf(number):
        errors[field] = "Enter a valid number."
        return default
    if number < 0:
        errors[field] = "Amount cannot be negative."
        return default
    if number > MAX_AMOUNT:
        errors[field] = "Amount is too large."
        return default
    return round(number, 2)


def validate_payload(data):
    """Return a clean dict or raise ValidationError."""
    if not isinstance(data, dict):
        raise ValidationError({"_": "Request body must be a JSON object."})

    errors = {}
    income = _to_amount(data.get("income"), "income", errors)
    fixed = _to_amount(data.get("fixed_expenses"), "fixed_expenses", errors)
    variable = _to_amount(data.get("variable_expenses"), "variable_expenses", errors)
    savings = _to_amount(data.get("savings"), "savings", errors, required=False)

    priority = data.get("priority") or "balanced"
    if priority not in PRIORITIES:
        errors["priority"] = "Choose a valid priority."

    currency = data.get("currency") or "INR"
    if currency not in CURRENCIES:
        errors["currency"] = "Unsupported currency."

    notes = data.get("notes") or ""
    if not isinstance(notes, str):
        errors["notes"] = "Notes must be text."
        notes = ""
    notes = notes.strip()[:500]

    goals = []
    raw_goals = data.get("goals") or []
    if not isinstance(raw_goals, list):
        errors["goals"] = "Goals must be a list."
        raw_goals = []
    if len(raw_goals) > MAX_GOALS:
        errors["goals"] = "You can add up to %d goals." % MAX_GOALS
        raw_goals = raw_goals[:MAX_GOALS]
    for index, item in enumerate(raw_goals):
        key = "goals[%d]" % index
        if not isinstance(item, dict):
            errors[key] = "Invalid goal."
            continue
        name = str(item.get("name") or "").strip()[:60]
        target_raw = item.get("target")
        has_target = not (
            target_raw is None or (isinstance(target_raw, str) and target_raw.strip() == "")
        )
        if not name and not has_target:
            continue  # empty row, ignore
        if not name:
            errors[key] = "Give this goal a name."
            continue
        target = None
        if has_target:
            target = _to_amount(target_raw, key, errors)
            if target <= 0:
                errors.setdefault(key, "Goal target must be more than zero.")
                continue
        goals.append({"name": name, "target": target})

    if errors:
        raise ValidationError(errors)

    return {
        "income": income,
        "fixed": fixed,
        "variable": variable,
        "savings": savings,
        "priority": priority,
        "currency": currency,
        "notes": notes,
        "goals": goals,
    }


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def _group_indian(integer_part):
    if len(integer_part) <= 3:
        return integer_part
    head, tail = integer_part[:-3], integer_part[-3:]
    parts = []
    while len(head) > 2:
        parts.insert(0, head[-2:])
        head = head[:-2]
    if head:
        parts.insert(0, head)
    return ",".join(parts + [tail])


def money(amount, currency="INR"):
    symbol = CURRENCIES.get(currency, "")
    amount = round(float(amount), 2)
    whole, _, frac = ("%.2f" % abs(amount)).partition(".")
    grouped = _group_indian(whole) if currency == "INR" else "{:,}".format(int(whole))
    text = grouped if frac == "00" else grouped + "." + frac
    return ("-" if amount < 0 else "") + symbol + text


def _pct(part, whole):
    return round(part / whole * 100, 1) if whole > 0 else 0.0


def _distribute_paise(total_paise, weights):
    """Split an integer number of paise by weights; result sums exactly to total."""
    weight_sum = sum(weights)
    if total_paise <= 0 or weight_sum <= 0:
        return [0] * len(weights)
    raw = [total_paise * w / weight_sum for w in weights]
    floors = [int(math.floor(r)) for r in raw]
    leftover = total_paise - sum(floors)
    order = sorted(range(len(weights)), key=lambda i: raw[i] - floors[i], reverse=True)
    for i in order[:leftover]:
        floors[i] += 1
    return floors


def _water_fill(total, weights, caps):
    """Share `total` by weights; no share may exceed its cap (None = no cap).

    Excess from capped shares is re-shared among the uncapped ones. Returns
    (shares, unplaced) where `unplaced` is what could not be placed because
    every share hit its cap.
    """
    shares = [0.0] * len(weights)
    active = [i for i, w in enumerate(weights) if w > 0]
    remaining = total
    while active and remaining > 1e-9:
        weight_sum = sum(weights[i] for i in active)
        capped = []
        for i in active:
            proposal = remaining * weights[i] / weight_sum
            room = None if caps[i] is None else caps[i] - shares[i]
            if room is not None and proposal >= room - 1e-9:
                capped.append((i, max(room, 0.0)))
        if not capped:
            for i in active:
                shares[i] += remaining * weights[i] / weight_sum
            remaining = 0.0
            break
        for i, room in capped:
            shares[i] += room
            remaining -= room
            active.remove(i)
    return shares, max(remaining, 0.0)


def _note_flags(notes):
    text = notes.lower()
    return {
        "debt": bool(re.search(r"\b(debt|loan|emi|credit card|owe|borrow)", text)),
        "irregular": bool(re.search(r"\b(irregular|freelanc|variable income|commission|gig|seasonal)", text)),
        "dependents": bool(re.search(r"\b(dependent|child|children|kid|parent|family|spouse|wife|husband)", text)),
    }


# --------------------------------------------------------------------------- #
# Main entry point
# --------------------------------------------------------------------------- #
def analyze(data):
    """Validate `data` and return the full plan as a JSON-serialisable dict."""
    d = validate_payload(data)
    cur = d["currency"]
    income, fixed, variable, savings = d["income"], d["fixed"], d["variable"], d["savings"]
    goals = d["goals"]
    flags = _note_flags(d["notes"])

    total_expenses = round(fixed + variable, 2)
    remaining = round(income - total_expenses, 2)
    months_covered = round(savings / total_expenses, 1) if total_expenses > 0 else None

    if income <= 0:
        status = "no_income"
    elif remaining > 0:
        status = "surplus"
    elif remaining == 0:
        status = "break_even"
    else:
        status = "deficit"

    summary = {
        "income": income,
        "fixed_expenses": fixed,
        "variable_expenses": variable,
        "total_expenses": total_expenses,
        "remaining": remaining,
        "existing_savings": savings,
        "expense_ratio": _pct(total_expenses, income),
        "fixed_ratio": _pct(fixed, income),
        "variable_ratio": _pct(variable, income),
        "emergency_months_covered": months_covered,
        "status": status,
        "priority": d["priority"],
        "priority_label": PRIORITIES[d["priority"]],
    }

    # ---- emergency fund facts ------------------------------------------------
    emergency_target = round(total_expenses * EMERGENCY_TARGET_MONTHS, 2)
    emergency_min = round(total_expenses * EMERGENCY_MIN_MONTHS, 2)
    emergency_gap = round(max(emergency_target - savings, 0.0), 2)

    # ---- allocation ----------------------------------------------------------
    surplus = max(remaining, 0.0) if income > 0 else 0.0
    surplus_paise = int(round(surplus * 100))
    amounts = {b: 0.0 for b in BUCKETS}
    goal_plan = []
    weights_used = {b: 0.0 for b in BUCKETS}

    if surplus_paise > 0:
        weights = dict(BASE_WEIGHTS[d["priority"]])

        # Adjust for how well the existing savings already cover emergencies.
        if months_covered is not None:
            if months_covered < 1:
                weights["emergency"] += 20
            elif months_covered < EMERGENCY_MIN_MONTHS:
                weights["emergency"] += 10
            elif months_covered >= EMERGENCY_TARGET_MONTHS:
                weights["emergency"] = 5
        if flags["debt"]:
            weights["flexible"] += 5  # leaves room to pay down debt faster
        if flags["irregular"] or flags["dependents"]:
            weights["emergency"] += 10
        if not goals:
            weights["goals"] = 0

        caps = {
            "emergency": emergency_gap if total_expenses > 0 else 0.0,
            "goals": None,
            "savings": None,
            "flexible": None,
        }
        target_values = [g["target"] for g in goals]
        if goals and all(t is not None for t in target_values):
            caps["goals"] = float(sum(target_values))

        order = list(BUCKETS)
        shares, unplaced = _water_fill(
            surplus, [weights[b] for b in order], [caps[b] for b in order]
        )
        amounts = dict(zip(order, shares))
        amounts["savings"] += unplaced  # nothing else can absorb it
        weight_total = sum(weights.values()) or 1
        weights_used = {b: weights[b] / weight_total for b in BUCKETS}

        # Split the goals bucket across individual goals.
        if goals and amounts["goals"] > 0:
            known = [t for t in target_values if t is not None]
            fallback = (sum(known) / len(known)) if known else 1.0
            goal_weights = [t if t is not None else fallback for t in target_values]
            goal_caps = [t for t in target_values]
            goal_shares, goal_left = _water_fill(amounts["goals"], goal_weights, goal_caps)
            amounts["goals"] -= goal_left
            amounts["savings"] += goal_left
        else:
            goal_shares = [0.0] * len(goals)
    else:
        goal_shares = [0.0] * len(goals)

    # Round everything to whole paise so totals match exactly.
    bucket_paise = _distribute_paise(
        surplus_paise, [max(amounts[b], 0.0) for b in BUCKETS]
    ) if surplus_paise > 0 else [0, 0, 0, 0]
    allocation = {b: bucket_paise[i] / 100 for i, b in enumerate(BUCKETS)}

    goal_paise = _distribute_paise(
        int(round(allocation["goals"] * 100)), goal_shares
    ) if goals else []
    for goal, paise in zip(goals, goal_paise):
        monthly = paise / 100
        months = None
        if goal["target"] and monthly > 0:
            months = int(math.ceil(goal["target"] / monthly - 1e-9))
        goal_plan.append(
            {
                "name": goal["name"],
                "target": goal["target"],
                "monthly": monthly,
                "months_to_goal": months,
            }
        )

    allocation_view = {
        b: {
            "amount": allocation[b],
            "percent_of_surplus": _pct(allocation[b], surplus),
            "percent_of_income": _pct(allocation[b], income),
        }
        for b in BUCKETS
    }

    emergency_monthly = allocation["emergency"]
    emergency = {
        "target_months": EMERGENCY_TARGET_MONTHS,
        "target": emergency_target,
        "minimum": emergency_min,
        "current": savings,
        "gap": emergency_gap,
        "months_covered": months_covered,
        "monthly_contribution": emergency_monthly,
        "months_to_target": (
            int(math.ceil(emergency_gap / emergency_monthly - 1e-9))
            if emergency_monthly > 0 and emergency_gap > 0
            else (0 if emergency_gap == 0 and total_expenses > 0 else None)
        ),
    }

    # ---- observations / warnings / recommendations -----------------------------
    observations, warnings, recommendations = [], [], []

    def warn(level, message):
        warnings.append({"level": level, "message": message})

    if status == "no_income":
        warn("danger", "No monthly income was entered, so there is nothing to allocate. Add your income to get a plan.")
        if total_expenses > 0:
            observations.append(
                "Your expenses of %s a month are not covered by any income right now." % money(total_expenses, cur)
            )
    else:
        observations.append(
            "Your expenses take up %s%% of your income (%s%% fixed, %s%% variable)."
            % (summary["expense_ratio"], summary["fixed_ratio"], summary["variable_ratio"])
        )
        if status == "surplus":
            observations.append(
                "You have %s left each month, which is %s%% of your income."
                % (money(remaining, cur), _pct(remaining, income))
            )

    if status == "deficit":
        deficit = round(-remaining, 2)
        warn("danger", "Your expenses exceed your income by %s each month." % money(deficit, cur))
        if variable >= deficit:
            fix = "Cutting variable expenses by %s (%s%% of them) would bring you to break-even." % (
                money(deficit, cur), _pct(deficit, variable))
        else:
            fix = (
                "Even removing all variable expenses leaves a gap of %s, so fixed costs (rent, EMIs, subscriptions) "
                "or income need attention too." % money(round(deficit - variable, 2), cur)
            )
        recommendations.append(
            {
                "title": "Close the monthly gap first",
                "detail": "Until income covers expenses, no money can be safely set aside. " + fix,
            }
        )
    elif status == "break_even":
        warn("warning", "Your income exactly matches your expenses, leaving nothing to save or allocate.")
        recommendations.append(
            {
                "title": "Create some breathing room",
                "detail": "Even a small cut in variable spending would let you start building a safety cushion.",
            }
        )

    if income > 0 and summary["expense_ratio"] >= 90 and status == "surplus":
        warn("warning", "Expenses use %s%% of your income. A small surprise bill could push you into a deficit." % summary["expense_ratio"])

    if total_expenses > 0:
        if savings <= 0:
            warn("warning", "You have no existing savings, so an unexpected expense would have to be covered by borrowing.")
        elif months_covered < 1:
            warn("warning", "Your savings cover less than one month of expenses (%s months)." % months_covered)
        elif months_covered < EMERGENCY_MIN_MONTHS:
            observations.append(
                "Your savings cover %s months of expenses. Aim for at least %d." % (months_covered, EMERGENCY_MIN_MONTHS)
            )
        elif months_covered >= EMERGENCY_TARGET_MONTHS:
            observations.append(
                "Your savings already cover %s months of expenses, which meets the common %d-month guideline."
                % (months_covered, EMERGENCY_TARGET_MONTHS)
            )
        else:
            observations.append("Your savings cover %s months of expenses." % months_covered)

    if income > 0:
        if summary["fixed_ratio"] > 50:
            warn("warning", "Fixed expenses are %s%% of income. A common guideline is to keep them around 50%%." % summary["fixed_ratio"])
            recommendations.append(
                {
                    "title": "Review your fixed costs",
                    "detail": "Rent, EMIs, insurance and subscriptions are hard to change month to month, but renegotiating "
                    "or dropping one can free up money permanently.",
                }
            )
        if summary["variable_ratio"] > 30:
            potential = round(variable * 0.10, 2)
            observations.append("Variable spending is %s%% of income, which is on the higher side." % summary["variable_ratio"])
            recommendations.append(
                {
                    "title": "Expenses that may need attention",
                    "detail": "Variable spending (food, travel, shopping, entertainment) is the easiest area to adjust. "
                    "Trimming it by 10%% would free about %s a month." % money(potential, cur),
                }
            )

    if surplus_paise > 0:
        pr = d["priority"]
        em = allocation_view["emergency"]
        if allocation["emergency"] > 0:
            if months_covered is not None and months_covered < EMERGENCY_MIN_MONTHS:
                why = "your savings cover only %s months of expenses, so protection comes first" % months_covered
            elif pr == "emergency":
                why = "you chose to build an emergency fund first"
            else:
                why = "a cushion of about %d months of expenses protects every other goal" % EMERGENCY_TARGET_MONTHS
            extra = ""
            if emergency["months_to_target"]:
                extra = " At this pace you would reach the %d-month target in about %d months." % (
                    EMERGENCY_TARGET_MONTHS, emergency["months_to_target"])
            recommendations.append(
                {
                    "title": "Emergency fund: %s a month" % money(allocation["emergency"], cur),
                    "detail": "This is %s%% of what you have left because %s.%s" % (em["percent_of_surplus"], why, extra),
                }
            )
        elif total_expenses > 0 and emergency_gap == 0:
            recommendations.append(
                {
                    "title": "Emergency fund is covered",
                    "detail": "Your existing savings already meet the %d-month target, so new money goes towards your goals and growth instead."
                    % EMERGENCY_TARGET_MONTHS,
                }
            )

        if goal_plan:
            lines = []
            for g in goal_plan:
                if g["monthly"] <= 0:
                    continue
                if g["months_to_goal"]:
                    lines.append("%s: %s a month, reaching %s in about %d months"
                                 % (g["name"], money(g["monthly"], cur), money(g["target"], cur), g["months_to_goal"]))
                else:
                    lines.append("%s: %s a month" % (g["name"], money(g["monthly"], cur)))
            if lines:
                recommendations.append(
                    {
                        "title": "Goals: %s a month" % money(allocation["goals"], cur),
                        "detail": "Your goals receive %s%% of your surplus. %s." % (
                            allocation_view["goals"]["percent_of_surplus"], "; ".join(lines)),
                    }
                )
            if any(g["target"] is None for g in goal_plan):
                recommendations.append(
                    {
                        "title": "Add target amounts to your goals",
                        "detail": "Goals without a target amount share the money evenly. Adding a target lets FundPilot "
                        "estimate how many months each goal will take.",
                    }
                )
        else:
            recommendations.append(
                {
                    "title": "Add a financial goal",
                    "detail": "You did not enter a goal, so that share went to emergency savings and long-term savings. "
                    "Naming a goal such as travel or a laptop lets FundPilot plan for it.",
                }
            )

        if allocation["savings"] > 0:
            recommendations.append(
                {
                    "title": "Savings and growth: %s a month" % money(allocation["savings"], cur),
                    "detail": "Money not needed for emergencies or goals can build long-term wealth. For education only: "
                    "options people commonly consider include recurring deposits, public provident fund or "
                    "diversified index funds through a regular monthly plan. Returns are never guaranteed and "
                    "investments can lose value, so read the terms or speak to a registered adviser first.",
                }
            )
        if allocation["flexible"] > 0:
            recommendations.append(
                {
                    "title": "Flexible money: %s a month" % money(allocation["flexible"], cur),
                    "detail": "Keeping some money free for personal spending makes a plan easier to stick to. "
                    "If you have a debt, using this amount for extra repayments is a good option.",
                }
            )
        if pr == "spending":
            recommendations.append(
                {
                    "title": "You chose to reduce spending",
                    "detail": "Cutting just 5%% of your variable spending (about %s a month) goes straight into your surplus. "
                    "Review your three biggest discretionary categories first." % money(round(variable * 0.05, 2), cur),
                }
            )

    if flags["debt"]:
        recommendations.append(
            {
                "title": "Pay attention to debt",
                "detail": "You mentioned debt or loans. Paying off high-interest debt such as credit cards usually saves more "
                "than most savings products earn, so consider using flexible money for extra repayments.",
            }
        )
    if flags["irregular"]:
        recommendations.append(
            {
                "title": "Irregular income needs a bigger buffer",
                "detail": "When income varies month to month, lean towards the upper end of the emergency target (6 months or more).",
            }
        )
    if flags["dependents"]:
        recommendations.append(
            {
                "title": "People depend on you",
                "detail": "With family members relying on your income, a full emergency fund and adequate insurance matter more.",
            }
        )

    if income > 0 and not recommendations:
        recommendations.append(
            {"title": "Keep tracking your plan", "detail": "Revisit this plan whenever your income or expenses change."}
        )

    # ---- chart data (frontend renders these; keeps one source of truth) --------
    chart_allocation = [
        ("Fixed expenses", fixed),
        ("Variable expenses", variable),
        ("Emergency fund", allocation["emergency"]),
        ("Goals", allocation["goals"]),
        ("Savings and growth", allocation["savings"]),
        ("Flexible", allocation["flexible"]),
    ]
    chart_allocation = [(k, v) for k, v in chart_allocation if v > 0]
    charts = {
        "allocation": {"labels": [k for k, _ in chart_allocation], "values": [v for _, v in chart_allocation]},
        "expenses": {
            "labels": ["Fixed", "Variable", "Total expenses"],
            "values": [fixed, variable, total_expenses],
        },
        "budget": {
            "labels": ["Emergency fund", "Goals", "Savings and growth", "Flexible"],
            "values": [allocation[b] for b in ("emergency", "goals", "savings", "flexible")],
        },
    }

    return {
        "summary": summary,
        "allocation": allocation_view,
        "weights": {b: round(weights_used[b] * 100, 1) for b in BUCKETS},
        "goal_plan": goal_plan,
        "emergency": emergency,
        "observations": observations,
        "warnings": warnings,
        "recommendations": recommendations,
        "charts": charts,
        "engine": "rule-based",
        "disclaimer": "FundPilot gives educational guidance based on the numbers you entered. It is not "
        "personalised financial advice, and it does not promise or predict investment returns.",
    }
