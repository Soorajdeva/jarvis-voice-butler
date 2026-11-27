"""
Vercel Serverless Python entrypoint for jarvis_new service.
Provides an HTTP health and status handler when deployed on Vercel.
"""

from http.server import BaseHTTPRequestHandler
import json
import os


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()

        frontend_url = os.environ.get("FRONTEND_URL", None)

        payload = {
            "status": "online",
            "service": "jarvis_new",
            "runtime": "python",
            "frontend_url": frontend_url,
            "version": "1.0.0",
        }
        self.wfile.write(json.dumps(payload).encode("utf-8"))

    def do_HEAD(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
