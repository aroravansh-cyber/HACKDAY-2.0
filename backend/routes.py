from flask import Blueprint, jsonify, request

from recommendation import ValidationError, analyze

api = Blueprint("api", __name__, url_prefix="/api")


@api.get("/health")
def health():
    return jsonify({"status": "ok"})


@api.post("/analyze")
def analyze_route():
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"error": "Send a JSON body with Content-Type: application/json."}), 400
    try:
        # The payload is processed in memory only; it is never logged or stored.
        result = analyze(payload)
    except ValidationError as exc:
        return jsonify({"error": "Please correct the highlighted fields.", "fields": exc.errors}), 400
    return jsonify(result)
