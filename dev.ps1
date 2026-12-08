# Sobe e para o SO2 no Windows.
# Uso, cada um na sua aba do terminal do Cursor:
#   .\dev.ps1 up
#   .\dev.ps1 api
#   .\dev.ps1 web
#   .\dev.ps1 down

param(
    [Parameter(Position = 0)]
    [ValidateSet('up', 'api', 'web', 'down')]
    [string]$Command = 'up'
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

switch ($Command) {
    'up' {
        docker start so2_postgres_iam
        if ($LASTEXITCODE -ne 0) {
            throw 'Não consegui iniciar so2_postgres_iam. Abra o Docker Desktop e confira se esse container existe.'
        }

        docker compose -f (Join-Path $root 'docker-compose.yml') up -d mailpit minio minio-init
        if ($LASTEXITCODE -ne 0) {
            throw 'Mailpit ou MinIO não subiram. A mensagem acima é o erro; não inicie a API ainda.'
        }

        $limite = (Get-Date).AddSeconds(90)
        do {
            $estado = docker inspect so2_minio_init --format '{{.State.Status}} {{.State.ExitCode}}' 2>$null
            if ($LASTEXITCODE -ne 0) {
                throw 'O preparo do bucket MinIO (so2_minio_init) não foi criado.'
            }
            if ($estado -eq 'exited 0') { break }
            if ($estado -like 'exited *') {
                throw "O preparo do bucket MinIO falhou ($estado). Veja: docker logs so2_minio_init"
            }
            if ((Get-Date) -gt $limite) {
                throw 'O MinIO não terminou de preparar o bucket a tempo.'
            }
            Start-Sleep -Seconds 1
        } while ($true)

        foreach ($nome in @('so2_postgres_iam', 'so2_mailpit', 'so2_minio')) {
            $rodando = docker inspect $nome --format '{{.State.Running}}'
            if ($LASTEXITCODE -ne 0 -or $rodando -ne 'true') {
                throw "$nome não está em execução."
            }
        }

        Write-Host ''
        Write-Host 'Infra no ar. Banco :5433, Mailpit :8025, MinIO :9000.'
        Write-Host 'Em outra aba: .\dev.ps1 api'
        Write-Host 'Em outra aba: .\dev.ps1 web'
    }
    'api' {
        Set-Location (Join-Path $root 'backend')
        mvn spring-boot:run
    }
    'web' {
        Set-Location (Join-Path $root 'frontend-react')
        if (-not (Test-Path 'node_modules')) {
            npm install
        }
        npm run dev
    }
    'down' {
        docker compose -f (Join-Path $root 'docker-compose.yml') stop mailpit minio
        docker stop so2_postgres_iam
        Write-Host 'Banco, Mailpit e MinIO parados. API e site: Ctrl+C na aba de cada um.'
    }
}
