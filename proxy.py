#!/usr/bin/env python3
import http.server
import json
import urllib.request
import urllib.parse
import sys
from pathlib import Path

PORT = 3000
PUBLIC_DIR = Path(__file__).parent

class ProxyHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC_DIR), **kwargs)

    def do_OPTIONS(self):
        """Handle CORS preflight requests."""
        if self.path == '/api/gemini':
            self.send_response(204)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.end_headers()
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        """Handle POST requests."""
        if self.path == '/api/gemini':
            self.handle_gemini_proxy()
        else:
            self.send_response(404)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({'error': 'Not Found'}).encode())

    def handle_gemini_proxy(self):
        """Proxy requests to Gemini API."""
        try:
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length)
            payload = json.loads(body)
        except Exception as e:
            self.send_response(400)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'error': str(e)}).encode())
            return

        api_key = payload.get('apiKey', '')
        prompt = payload.get('prompt', '')
        temperature = payload.get('temperature', 0.2)
        max_output = payload.get('maxOutputTokens', 2000)

        if not api_key or not prompt:
            self.send_response(400)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'error': 'Missing apiKey or prompt'}).encode())
            return

        # Build Gemini API request
        url = 'https://generativelanguage.googleapis.com/v1beta3/models/gemini-1.5-pro:generateContent'
        params = {'key': api_key}
        url_with_params = url + '?' + urllib.parse.urlencode(params)

        request_body = json.dumps({
            'contents': [
                {
                    'role': 'user',
                    'parts': [{'text': prompt}]
                }
            ],
            'generationConfig': {
                'temperature': temperature,
                'maxOutputTokens': max_output
            }
        }).encode('utf-8')

        req = urllib.request.Request(
            url_with_params,
            data=request_body,
            headers={'Content-Type': 'application/json'},
            method='POST'
        )

        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                response_data = response.read()
                self.send_response(response.status)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(response_data)
                print(f"[Gemini Proxy] {response.status} -> {url}", file=sys.stderr)
        except urllib.error.HTTPError as e:
            error_body = e.read()
            self.send_response(e.code)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(error_body)
            print(f"[Gemini Proxy] {e.code} {e.reason} -> {url}", file=sys.stderr)
        except Exception as e:
            self.send_response(502)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            error_json = json.dumps({'error': str(e)}).encode()
            self.wfile.write(error_json)
            print(f"[Gemini Proxy] Error: {e}", file=sys.stderr)

    def log_message(self, format, *args):
        """Suppress default logging."""
        if '/api/gemini' in self.path:
            print(f"[{self.client_address[0]}] {format % args}", file=sys.stderr)

if __name__ == '__main__':
    server = http.server.HTTPServer(('localhost', PORT), ProxyHandler)
    print(f"Server đang chạy tại http://localhost:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer dừng.")
        server.server_close()
