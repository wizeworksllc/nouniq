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
# A value that can be missing. Own addresses stay closed without it (ADR-031).
function Get-OptionalValue([string]$key, [string]$pattern) {
    $value = az keyvault secret show --vault-name kv-nouniq-prod-cus --name "nouniq-$key" --only-show-errors --query value -o tsv 2>$null
    if ($LASTEXITCODE -or !$value) { return $null }
    if ($value -cnotmatch $pattern) { throw "Invalid secret for $key" }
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
$edgeToken = Get-OptionalValue cloudflare-token '^[A-Za-z0-9_-]{30,200}$'
$edgeZone = Get-OptionalValue cloudflare-zone '^[a-f0-9]{32}$'
if ($edgeToken -and $edgeZone) {
    Set-ReleaseSecret nouniq-edge @{NOUNIQ_CLOUDFLARE_TOKEN=$edgeToken; NOUNIQ_CLOUDFLARE_ZONE=$edgeZone}
} else {
    Write-Output 'No Cloudflare key in Key Vault. Own addresses stay closed.'
}
# Mail goes out through Resend (ADR-032). Without the key, NounIQ sends no mail.
$resendKey = Get-OptionalValue resend-apikey '^re_[A-Za-z0-9_]{16,200}$'
if ($resendKey) {
    Set-ReleaseSecret nouniq-mail @{NOUNIQ_RESEND_KEY=$resendKey}
} else {
    Write-Output 'No Resend key in Key Vault. NounIQ sends no mail.'
}
# The console of WizeWorks reads and stops spam accounts with this (ADR-044).
$operatorToken = Get-OptionalValue operator-token '^[A-Za-z0-9_-]{32,200}$'
if ($operatorToken) {
    Set-ReleaseSecret nouniq-operator @{NOUNIQ_OPERATOR_TOKEN=$operatorToken}
} else {
    Write-Output 'No operator token in Key Vault. The WizeWorks console cannot connect.'
}
Set-ReleaseObjects runtime.yaml
foreach ($deployment in @('nouniq-api','nouniq-worker')) {
    Invoke-ReleaseCluster rollout status "deployment/$deployment" --timeout=4m
}
Invoke-ReleaseCluster get pods -o wide
