# Run with PowerShell 7, a signed-in Azure CLI and the Sparx kubectl context.
param([Parameter(Mandatory)][ValidatePattern('^[a-z0-9][a-z0-9-]{0,28}[a-z0-9]$')][string]$Tag)
$ErrorActionPreference = 'Stop'
$ctx = 'aks-sparx-prod-cus'
$registry = 'crnouniqprodcus'
$server = 'psql-nouniq-prod-cus.postgres.database.azure.com'
$job = "nouniq-migrate-$Tag"
$bootstrap = "nouniq-bootstrap-$Tag"
function Invoke-ReleaseCluster {
    kubectl --context $ctx -n nouniq @args
    if ($LASTEXITCODE) { throw 'Cluster operation failed' }
}
function Get-ReleaseImage([string]$target) {
    $repo = "nouniq/$target"
    $digest = az acr repository show --name $registry --image "$($repo):$Tag" --query digest --only-show-errors -o tsv
    if ($LASTEXITCODE -or $digest -cnotmatch '^sha256:[0-9a-f]{64}$') { throw "No image for $target" }
    "$registry.azurecr.io/$repo@$digest"
}
function Get-ReleaseValue([string]$key) {
    $value = az keyvault secret show --vault-name kv-nouniq-prod-cus --name "nouniq-$key" --only-show-errors --query value -o tsv
    if ($LASTEXITCODE -or $value -cnotmatch '^[A-Za-z0-9]{48}$') { throw "Invalid secret for $key" }
    $value
}
function Set-ReleaseSecret([string]$name, [hashtable]$values) {
    $data = @{}
    foreach ($key in $values.Keys) {
        $data[$key] = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($values[$key]))
    }
    $payload = @{ apiVersion='v1'; kind='Secret'; metadata=@{name=$name;namespace='nouniq'}; data=$data }
    $payload | ConvertTo-Json -Depth 6 -Compress | kubectl --context $ctx -n nouniq apply --server-side -f - *> $null
    if ($LASTEXITCODE) { throw "Secret sync failed for $name" }
}
function Set-ReleaseObjects([string]$file) {
    $yaml = Get-Content -Raw -LiteralPath "$PSScriptRoot/$file"
    $yaml.Replace('APP_IMAGE',$app).Replace('MIGRATION_IMAGE',$migration).Replace('RELEASE_TAG',$Tag) |
        kubectl --context $ctx apply -f -
    if ($LASTEXITCODE) { throw "Apply failed for $file" }
}

$actual = kubectl config view --context $ctx --minify -o jsonpath='{.clusters[0].cluster.server}'
$expected = az aks show -g rg-sparx-prod-cus -n $ctx --query fqdn -o tsv
if (!$expected -or ([uri]$actual).Host -ne $expected) { throw 'AKS target mismatch' }
$app = Get-ReleaseImage app
$migration = Get-ReleaseImage migration
Write-Output $app,$migration
Set-ReleaseObjects base.yaml
if (Invoke-ReleaseCluster get job $job --ignore-not-found -o name) { throw 'Use a new release tag' }
$dbPassword = Get-ReleaseValue app
$authPassword = Get-ReleaseValue auth
$signing = Get-ReleaseValue signing
Set-ReleaseSecret $bootstrap @{PGPASSWORD=(Get-ReleaseValue owner); APP_PASSWORD=$dbPassword; AUTH_PASSWORD=$authPassword}
try {
    Set-ReleaseObjects migrate.yaml
    $until = (Get-Date).AddMinutes(8)
    do {
        Start-Sleep -Seconds 4
        $status = (Invoke-ReleaseCluster get job $job -o json | ConvertFrom-Json).status
        if ($status.failed -or $status.succeeded) {
            Invoke-ReleaseCluster logs "job/$job" --tail=12
            if ($status.failed) { throw 'Migration failed' }
            break
        }
    } while ((Get-Date) -lt $until)
    if (!$status.succeeded) { throw 'Migration timed out' }
} finally {
    Invoke-ReleaseCluster delete secret $bootstrap --ignore-not-found
}
Set-ReleaseSecret nouniq-db @{DATABASE_URL="postgresql://nouniq_app:$dbPassword@$($server):5432/nouniq?sslmode=verify-full"}
Set-ReleaseSecret nouniq-api @{AUTH_DATABASE_URL="postgresql://nouniq_auth:$authPassword@$($server):5432/nouniq?sslmode=verify-full"; NOUNIQ_SIGNING_SECRET=$signing}
Set-ReleaseObjects runtime.yaml
foreach ($deployment in @('nouniq-api','nouniq-worker')) {
    Invoke-ReleaseCluster rollout status "deployment/$deployment" --timeout=4m
}
Invoke-ReleaseCluster get pods -o wide
