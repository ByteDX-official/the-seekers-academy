[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$ExistingCheckout,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{40}$')][string]$ApprovedCommit,
    [Parameter(Mandatory)][string]$ProductionConfig,
    [Parameter(Mandatory)][string]$Destination
)
$ErrorActionPreference = 'Stop'
$checkout = (Resolve-Path -LiteralPath $ExistingCheckout).Path
$configuration = (Resolve-Path -LiteralPath $ProductionConfig).Path
$target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
if (Test-Path -LiteralPath $target) { throw 'Use a new destination for the detached release worktree.' }
& git -C $checkout fetch origin refs/heads/development/academy-pwa
if ($LASTEXITCODE -ne 0) { throw 'Unable to fetch the development branch.' }
$head = (& git -C $checkout rev-parse FETCH_HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or $head -ne $ApprovedCommit) { throw 'The branch does not match the reviewed commit.' }
& git -C $checkout worktree add --detach $target $ApprovedCommit
if ($LASTEXITCODE -ne 0) { throw 'Unable to create the release worktree.' }
$copy = Join-Path $target 'wrangler.release.jsonc'
$content = [System.IO.File]::ReadAllText($configuration)
[System.IO.File]::WriteAllText($copy, $content, [System.Text.UTF8Encoding]::new($false))
Push-Location $target
try {
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Locked dependency install failed.' }
    & npm.cmd run deploy:check -- $copy
    if ($LASTEXITCODE -ne 0) { throw 'The private release configuration failed validation.' }
} finally {
    Pop-Location
}
Write-Output $target
