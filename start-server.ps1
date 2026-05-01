# Simple HTTP Server for Windows PowerShell
param(
    [int]$Port = 8000
)

$PublicDir = $PSScriptRoot
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")

try {
    $listener.Start()
    Write-Host "Server đang chạy tại http://localhost:$Port"
    Write-Host "Nhấn Ctrl+C để dừng server`n"
    
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        
        $urlPath = $request.Url.LocalPath
        $method = $request.HttpMethod
        
        # CORS headers for all responses
        $response.AddHeader("Access-Control-Allow-Origin", "*")
        $response.AddHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        $response.AddHeader("Access-Control-Allow-Headers", "Content-Type")
        
        # Handle CORS preflight
        if ($method -eq "OPTIONS") {
            $response.StatusCode = 204
            $response.OutputStream.Close()
            continue
        }
        
        # Handle API proxy
        if ($urlPath -eq "/api/gemini" -and $method -eq "POST") {
            try {
                $reader = New-Object System.IO.StreamReader($request.InputStream)
                $body = $reader.ReadToEnd()
                $payload = $body | ConvertFrom-Json
                
                $apiKey = $payload.apiKey
                $prompt = $payload.prompt
                
                $geminiUrl = "https://generativelanguage.googleapis.com/v1/models/gemini-pro:generateContent?key=$([System.Web.HttpUtility]::UrlEncode($apiKey))"
                
                $geminiBody = @{
                    contents = @(@{
                        role = "user"
                        parts = @(@{ text = $prompt })
                    })
                    generationConfig = @{
                        temperature = 0.2
                        maxOutputTokens = 2000
                    }
                } | ConvertTo-Json -Depth 10
                
                $geminiResponse = Invoke-RestMethod -Uri $geminiUrl -Method POST -ContentType "application/json" -Body $geminiBody -ErrorAction Stop
                $geminiJson = $geminiResponse | ConvertTo-Json -Depth 10
                
                $response.StatusCode = 200
                $response.ContentType = "application/json; charset=utf-8"
                $responseBytes = [System.Text.Encoding]::UTF8.GetBytes($geminiJson)
                $response.ContentLength64 = $responseBytes.Length
                $response.OutputStream.Write($responseBytes, 0, $responseBytes.Length)
                
                Write-Host "[Proxy] 200 OK - Gemini response sent"
            } catch {
                $statusCode = 502
                $errorMsg = $_.Exception.Message
                if ($_.Exception.Response) {
                    $statusCode = $_.Exception.Response.StatusCode
                }
                
                $response.StatusCode = $statusCode
                $response.ContentType = "application/json; charset=utf-8"
                $errorJson = @{ error = $errorMsg } | ConvertTo-Json
                $errorBytes = [System.Text.Encoding]::UTF8.GetBytes($errorJson)
                $response.ContentLength64 = $errorBytes.Length
                $response.OutputStream.Write($errorBytes, 0, $errorBytes.Length)
                
                Write-Host "[Proxy] $statusCode - Error: $errorMsg"
            }
            $response.OutputStream.Close()
            continue
        }
        
        if ($urlPath -eq "/") { $urlPath = "/index.html" }
        
        $filePath = Join-Path $PublicDir $urlPath.TrimStart("/")

        
        if (Test-Path $filePath -PathType Leaf) {
            $fileContent = [System.IO.File]::ReadAllBytes($filePath)
            $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
            
            $mimeTypes = @{
                ".html" = "text/html; charset=utf-8"
                ".css"  = "text/css; charset=utf-8"
                ".js"   = "application/javascript; charset=utf-8"
                ".json" = "application/json; charset=utf-8"
                ".png"  = "image/png"
                ".jpg"  = "image/jpeg"
                ".jpeg" = "image/jpeg"
                ".svg"  = "image/svg+xml"
                ".ico"  = "image/x-icon"
            }
            
            $contentType = $mimeTypes[$ext]
            if (-not $contentType) { $contentType = "application/octet-stream" }
            $response.ContentType = $contentType
            $response.ContentLength64 = $fileContent.Length
            $response.StatusCode = 200
            $response.OutputStream.Write($fileContent, 0, $fileContent.Length)
        } else {
            $response.StatusCode = 404
            $response.ContentType = "text/plain; charset=utf-8"
            $errorMsg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $response.OutputStream.Write($errorMsg, 0, $errorMsg.Length)
        }
        
        $response.OutputStream.Close()
    }
} catch {
    Write-Error $_.Exception.Message
} finally {
    $listener.Stop()
    $listener.Close()
    Write-Host "Server dừng."
}
