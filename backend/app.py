import os

from flask import Flask, jsonify
from flask_cors import CORS

from routes import api


def create_app():
    app = Flask(__name__)
    app.json.sort_keys = False
    app.config["MAX_CONTENT_LENGTH"] = 64 * 1024  # requests are tiny; reject anything large

    # CORS_ORIGINS: comma-separated list of allowed frontend origins.
    # Unset or "*" allows any origin (fine for local development only).
    raw = os.environ.get("CORS_ORIGINS", "*").strip()
    origins = "*" if raw in ("", "*") else [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    CORS(app, resources={r"/api/*": {"origins": origins}}, methods=["GET", "POST", "OPTIONS"])

    app.register_blueprint(api)

    @app.after_request
    def no_store(response):
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/")
    def index():
        return jsonify({"name": "FundPilot API", "endpoints": ["GET /api/health", "POST /api/analyze"]})

    @app.errorhandler(404)
    def not_found(_):
        return jsonify({"error": "Not found."}), 404

    @app.errorhandler(413)
    def too_large(_):
        return jsonify({"error": "Request is too large."}), 413

    @app.errorhandler(500)
    def server_error(_):
        return jsonify({"error": "Something went wrong on the server."}), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", "5000")),
        debug=os.environ.get("FLASK_DEBUG", "0") == "1",
    )
