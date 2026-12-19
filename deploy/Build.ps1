# PowerShell 7. Run in a separate pwsh process so credentials never persist in a shell.
param([Parameter(Mandatory)][ValidatePattern('^[a-z0-9][a-z0-9-]{0,28}[a-z0-9]$')][string]$Tag)
$ErrorActionPreference='Stop'
$registry='crnouniqprodcus.azurecr.io'
$engine = docker context inspect --format '{{.Endpoints.docker.Host}}'
if ($LASTEXITCODE -or $engine -notmatch '^(npipe|unix)://') { throw 'Select a local Docker engine' }
$temp = Join-Path ([IO.Path]::GetTempPath()) ('nouniq-build-'+[guid]::NewGuid().ToString())
$config = Join-Path $temp 'config.json'
$oldConfig=$env:DOCKER_CONFIG
$oldHost=$env:DOCKER_HOST
$oldContext=$env:DOCKER_CONTEXT
New-Item -ItemType Directory -Path $temp | Out-Null
try {
    $token=az acr login --name crnouniqprodcus --expose-token --query accessToken --only-show-errors -o tsv
    if ($LASTEXITCODE -or !$token) { throw 'Registry sign-in failed' }
    $auth=[Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("00000000-0000-0000-0000-000000000000:$token"))
    @{auths=@{$registry=@{auth=$auth}}} | ConvertTo-Json -Depth 6 | Set-Content -Encoding ASCII -LiteralPath $config
    $env:DOCKER_CONFIG=$temp
    $env:DOCKER_HOST=$engine
    $env:DOCKER_CONTEXT=$null
    foreach($target in @('app','migration')){
        $image="$registry/nouniq/$($target):$Tag"
        docker build -f "$PSScriptRoot/../Dockerfile.release" --target $target --platform linux/amd64 --tag $image "$PSScriptRoot/.."
        if ($LASTEXITCODE) { throw "Build failed for $target" }
        docker push $image
        if ($LASTEXITCODE) { throw "Push failed for $target" }
    }
} finally {
    $env:DOCKER_CONFIG=$oldConfig
    $env:DOCKER_HOST=$oldHost
    $env:DOCKER_CONTEXT=$oldContext
    [IO.File]::Delete($config)
    # Some Docker clients leave plugin state. Do not recursively delete it.
    if (!(Get-ChildItem -Force -LiteralPath $temp)) { [IO.Directory]::Delete($temp) }
}
