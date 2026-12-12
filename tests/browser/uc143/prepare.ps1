$ErrorActionPreference = 'Stop'
$taskCompose = Join-Path $PSScriptRoot 'compose.yaml'
function Invoke-Uc143Compose {
    & docker compose -p uc143-phase1 -f $taskCompose @args
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose UC143 failed.' }
}
Invoke-Uc143Compose up -d --build --wait
# Copy the file instead of piping text: preserve Vietnamese UTF-8 on PowerShell.
Invoke-Uc143Compose cp (Join-Path $PSScriptRoot 'fixtures.sql') db:/tmp/uc143-fixtures.sql
Invoke-Uc143Compose exec -T db psql -U uc143 -d uc143 -v ON_ERROR_STOP=1 -f /tmp/uc143-fixtures.sql
Invoke-Uc143Compose exec -T db psql -U uc143 -d uc143 -c 'SELECT review_status, count(*) FROM knowledge.articles GROUP BY review_status ORDER BY review_status;'
