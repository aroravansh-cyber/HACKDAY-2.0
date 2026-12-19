// Where the Flask backend lives.
// Local development: leave as is (run the backend on port 5000).
// Netlify: netlify.toml regenerates this file at build time from the API_BASE_URL environment variable.
window.FUNDPILOT_CONFIG = { API_BASE_URL: "http://127.0.0.1:5000" };
