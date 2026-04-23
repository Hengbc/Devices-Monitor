param(
  [ValidateSet("up", "down", "logs", "logs-backend", "logs-frontend", "logs-scylla", "ps", "restart", "watch")]
  [string]$Action = "up",
  [int]$Tail = 120
)

$composeArgs = @("-f", "docker-compose.yml", "-f", "docker-compose.dev.yml")
$projectRoot = (Get-Location).Path

function Stop-StaleComposeDryRunProcesses {
  $markers = @(
    "compose -f docker-compose.yml -f docker-compose.dev.yml watch --dry-run",
    "compose -f docker-compose.yml -f docker-compose.dev.yml watch --dry-run --no-up"
  )

  $staleProcesses = Get-CimInstance Win32_Process |
    Where-Object {
      $process = $_
      if ($process.Name -notin @("docker.exe", "docker-compose.exe")) {
        return $false
      }
      if (-not $process.CommandLine) {
        return $false
      }
      if ($process.CommandLine -notlike "*$projectRoot*") {
        return $false
      }

      foreach ($marker in $markers) {
        if ($process.CommandLine -like "*$marker*") {
          return $true
        }
      }

      return $false
    }

  foreach ($staleProcess in $staleProcesses) {
    Stop-Process -Id $staleProcess.ProcessId -Force -ErrorAction SilentlyContinue
  }
}

switch ($Action) {
  "up" {
    Stop-StaleComposeDryRunProcesses
    docker compose @composeArgs up -d --build
  }
  "down" {
    docker compose @composeArgs down
  }
  "logs" {
    docker compose @composeArgs logs -f --tail $Tail --timestamps backend frontend scylla
  }
  "logs-backend" {
    docker compose @composeArgs logs -f --tail $Tail --timestamps backend
  }
  "logs-frontend" {
    docker compose @composeArgs logs -f --tail $Tail --timestamps frontend
  }
  "logs-scylla" {
    docker compose @composeArgs logs -f --tail $Tail --timestamps scylla
  }
  "ps" {
    docker compose @composeArgs ps
  }
  "restart" {
    Stop-StaleComposeDryRunProcesses
    docker compose @composeArgs down
    docker compose @composeArgs up -d --build
  }
  "watch" {
    Stop-StaleComposeDryRunProcesses
    docker compose @composeArgs up -d --build
    docker compose @composeArgs watch backend frontend
  }
}
