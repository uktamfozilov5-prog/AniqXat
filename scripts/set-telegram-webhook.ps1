$ErrorActionPreference = 'Stop'
$envPath = Join-Path (Get-Location) '.env'
if (-not (Test-Path -LiteralPath $envPath)) {
  Write-Error 'Local .env file was not found in the current directory.'
  exit 1
}

$contents = Get-Content -LiteralPath $envPath -Raw
$tokenMatch = [regex]::Match($contents, '(?m)^\s*TELEGRAM_BOT_TOKEN\s*=\s*(.*?)\s*$')
$secretMatch = [regex]::Match($contents, '(?m)^\s*TELEGRAM_WEBHOOK_SECRET\s*=\s*(.*?)\s*$')
if (-not $tokenMatch.Success -or -not $secretMatch.Success) {
  Write-Error 'TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET must both be set in .env.'
  exit 1
}
$token = $tokenMatch.Groups[1].Value.Trim().Trim('"').Trim("'")
$secret = $secretMatch.Groups[1].Value.Trim().Trim('"').Trim("'")
if ([string]::IsNullOrWhiteSpace($token) -or [string]::IsNullOrWhiteSpace($secret)) {
  Write-Error 'TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET must both be non-empty.'
  exit 1
}
if ($secret -cnotmatch '^[A-Za-z0-9_-]{1,256}$') {
  Write-Error 'TELEGRAM_WEBHOOK_SECRET must contain 1-256 ASCII letters, digits, underscores, or hyphens.'
  exit 1
}

$uri = "https://api.telegram.org/bot$token/setWebhook"
$body = @{
  url = 'https://aniqxat.netlify.app/.netlify/functions/telegram'
  secret_token = $secret
}
try {
  $result = Invoke-RestMethod -Uri $uri -Method Post -Body $body -TimeoutSec 30
  if (-not $result.ok) {
    Write-Error "Telegram rejected setWebhook ($($result.error_code)): $($result.description)"
    exit 1
  }
  Write-Output "Webhook registered: $($result.result.url)"
} catch {
  $details = $null
  if ($_.ErrorDetails.Message) {
    try {
      $details = $_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction Stop
    } catch {
      $details = $null
    }
  }
  if ($details) {
    [Console]::Error.WriteLine("Telegram rejected setWebhook ($($details.error_code)): $($details.description)")
  } else {
    [Console]::Error.WriteLine("Could not connect to Telegram API ($($_.Exception.GetType().Name)).")
  }
  exit 1
}
