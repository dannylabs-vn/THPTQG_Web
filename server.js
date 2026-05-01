const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.resolve(__dirname);
const MODEL = 'gemini-1.5-pro';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function sendResponse(res, statusCode, data, contentType, extraHeaders = {}) {
  res.writeHead(statusCode, { 'Content-Type': contentType, ...extraHeaders });
  res.end(data);
}

function serveStaticFile(req, res) {
  let filePath = new URL(req.url, `http://${req.headers.host}`).pathname;
  if (filePath === '/' || filePath === '') {
    filePath = '/index.html';
  }

  const absPath = path.join(PUBLIC_DIR, decodeURIComponent(filePath));
  if (!absPath.startsWith(PUBLIC_DIR)) {
    sendResponse(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
    return;
  }

  fs.stat(absPath, (err, stats) => {
    if (err || !stats.isFile()) {
      sendResponse(res, 404, 'Not Found', 'text/plain; charset=utf-8');
      return;
    }

    const ext = path.extname(absPath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    fs.readFile(absPath, (readErr, content) => {
      if (readErr) {
        sendResponse(res, 500, 'Internal Server Error', 'text/plain; charset=utf-8');
        return;
      }
      sendResponse(res, 200, content, contentType);
    });
  });
}

function proxyGemini(req, res) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    let payload;
    try {
      payload = JSON.parse(body);
    } catch (err) {
      sendResponse(res, 400, JSON.stringify({ error: 'Invalid JSON body' }), 'application/json; charset=utf-8');
      return;
    }

    const { apiKey, prompt, temperature = 0.2, maxOutputTokens = 2000, responseMimeType } = payload;
    if (!apiKey || !prompt) {
      sendResponse(res, 400, JSON.stringify({ error: 'Missing apiKey or prompt' }), 'application/json; charset=utf-8');
      return;
    }

    const endpoint = new URL(`https://generativelanguage.googleapis.com/v1beta3/models/${MODEL}:generateContent`);
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey.startsWith('AIza') || !apiKey.startsWith('AIza')) {
      endpoint.searchParams.append('key', apiKey);
    }

    const requestData = JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        temperature,
        maxOutputTokens,
        ...(responseMimeType && { responseMimeType })
      }
    });

    const options = {
      method: 'POST',
      hostname: endpoint.hostname,
      path: endpoint.pathname + endpoint.search,
      headers: {
        ...headers,
        'Content-Length': Buffer.byteLength(requestData)
      }
    };

    const proxyReq = https.request(options, proxyRes => {
      let responseData = '';
      proxyRes.on('data', chunk => { responseData += chunk; });
      proxyRes.on('end', () => {
        console.log(`[Gemini proxy] ${proxyRes.statusCode} ${proxyRes.statusMessage} -> ${endpoint.href}`);
        if (responseData.length > 0) {
          console.log('[Gemini proxy] body:', responseData.substring(0, 800));
        }
        const headers = { 'Content-Type': 'application/json; charset=utf-8', ...(req.corsHeaders || {}) };
        res.writeHead(proxyRes.statusCode || 500, headers);
        res.end(responseData);
      });
    });

    proxyReq.on('error', error => {
      sendResponse(res, 502, JSON.stringify({ error: error.message }), 'application/json; charset=utf-8');
    });

    proxyReq.write(requestData);
    proxyReq.end();
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/api/gemini') {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };

    if (req.method === 'OPTIONS') {
      sendResponse(res, 204, '', 'text/plain; charset=utf-8', corsHeaders);
      return;
    }

    if (req.method === 'POST') {
      req.corsHeaders = corsHeaders;
      proxyGemini(req, res);
      return;
    }

    sendResponse(res, 405, JSON.stringify({ error: 'Method Not Allowed' }), 'application/json; charset=utf-8', corsHeaders);
    return;
  }

  serveStaticFile(req, res);
});

server.listen(PORT, () => {
  console.log(`Server đang chạy tại http://localhost:${PORT}`);
});
