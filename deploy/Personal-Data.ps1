#Requires -Version 7.4
# Copy or delete the data of one person or one workspace in production (runbook 16).
# Run it in a separate pwsh process, with a signed-in Azure CLI and the Sparx kubectl context.
#   pwsh -NoProfile -File deploy/Personal-Data.ps1 copy-account -File C:\private\copy.json
#   pwsh -NoProfile -File deploy/Personal-Data.ps1 copy-workspace -File C:\private\copy.jsonl.gz
#   pwsh -NoProfile -File deploy/Personal-Data.ps1 delete-account
#   pwsh -NoProfile -File deploy/Personal-Data.ps1 delete-workspace
# It asks for the address or the number, so that they do not stay in the history of the shell.
param(
    [Parameter(Mandatory, Position=0)][ValidateSet('copy-account','copy-workspace','delete-account','delete-workspace')][string]$Action,
    [string]$File
)
$ErrorActionPreference = 'Stop'
$ctx = 'aks-sparx-prod-cus'
$registry = 'crnouniqprodcus'
$name = 'nouniq-personal-data-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
$copy = $Action.StartsWith('copy-')

if ($copy) {
    if (!$File) { throw 'Say where the copy goes: -File PATH' }
    $File = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($File)
    if (Test-Path -LiteralPath $File) { throw 'This file exists already.' }
    $folder = Split-Path $File
    if (!(Test-Path -LiteralPath $folder -PathType Container)) { throw 'The folder does not exist.' }
    git -C $folder rev-parse --is-inside-work-tree *> $null
    if (!$LASTEXITCODE) { throw 'Pick a folder outside of a code repository. This file has personal data.' }
}
$words = @($Action)
switch ($Action) {
    'copy-account'     { $words += Read-Host 'Email address of the account' }
    'copy-workspace'   { $words += Read-Host 'Workspace number (UUID)'; $words += '/tmp/copy' }
    'delete-account'   { $words += Read-Host 'Email address of the account'; $words += Read-Host 'Account number from the copy' }
    'delete-workspace' { $words += Read-Host 'Workspace number (UUID)'; $words += Read-Host 'Exact name of the workspace' }
}
if ($words | Where-Object { !$_ }) { throw 'Each answer needs a value.' }
if (!$copy -and (Read-Host 'Nobody can undo this. Type DELETE to go on') -cne 'DELETE') { throw 'Nothing changed.' }

$actual = kubectl config view --context $ctx --minify -o jsonpath='{.clusters[0].cluster.server}'
$expected = az aks show -g rg-sparx-prod-cus -n $ctx --query fqdn -o tsv
if (!$expected -or ([uri]$actual).Host -ne $expected) { throw 'AKS target mismatch' }

# The tool must know the same tables as the database, so take the image of the version that runs now.
$app = kubectl --context $ctx -n nouniq get deployment nouniq-api -o jsonpath='{.spec.template.spec.containers[0].image}'
if ($LASTEXITCODE -or $app -cnotmatch '@(sha256:[0-9a-f]{64})$') { throw 'Cannot read the version that runs now' }
$tag = az acr repository show --name $registry --image "nouniq/app@$($Matches[1])" --query 'tags[0]' --only-show-errors -o tsv
if ($LASTEXITCODE -or !$tag) { throw 'The version that runs now has no tag' }
$digest = az acr repository show --name $registry --image "nouniq/migration:$tag" --query digest --only-show-errors -o tsv
if ($LASTEXITCODE -or $digest -cnotmatch '^sha256:[0-9a-f]{64}$') { throw 'No tool image for this version' }

try {
    $owner = az keyvault secret show --vault-name kv-nouniq-prod-cus --name nouniq-owner --only-show-errors --query value -o tsv
    if ($LASTEXITCODE -or $owner -cnotmatch '^[A-Za-z0-9]{48}$') { throw 'Invalid secret for owner' }
    @{ apiVersion='v1'; kind='Secret'; metadata=@{name=$name;namespace='nouniq'}; stringData=@{PGPASSWORD=$owner} } |
        ConvertTo-Json -Depth 6 -Compress | kubectl --context $ctx create -f - *> $null
    if ($LASTEXITCODE) { throw 'The secret could not be made' }
    (Get-Content -Raw -LiteralPath "$PSScriptRoot/personal-data.yaml").Replace('DATA_NAME', $name).Replace('MIGRATION_IMAGE', "$registry.azurecr.io/nouniq/migration@$digest") |
        kubectl --context $ctx create -f - | Out-Null
    if ($LASTEXITCODE) { throw 'The pod could not be made' }
    kubectl --context $ctx -n nouniq wait --for=condition=Ready "pod/$name" --timeout=120s | Out-Null
    if ($LASTEXITCODE) { throw 'The pod did not start' }
    $answer = ConvertTo-Json -Compress -InputObject $words | kubectl --context $ctx -n nouniq exec -i $name -- node scripts/personal-data.ts -
    if ($LASTEXITCODE) { throw 'The tool stopped. Read the message above. A delete that stops changes nothing.' }
    if ($Action -eq 'copy-workspace') {
        kubectl --context $ctx -n nouniq exec $name -- cat /tmp/copy > $File
        $hash = (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($hash -cne ($answer | ConvertFrom-Json).digest) { Remove-Item -LiteralPath $File; throw 'The copy is damaged. Run it again.' }
        Write-Output "The copy is in $File" "SHA-256: $hash"
    } elseif ($copy) {
        $answer | Set-Content -LiteralPath $File
        Write-Output "The copy is in $File"
    } else { $answer }
} finally {
    $owner = $null
    kubectl --context $ctx -n nouniq delete pod,secret $name --ignore-not-found --wait=false
    if ($LASTEXITCODE) { Write-Warning "Delete the pod and the secret $name by hand." }
}
