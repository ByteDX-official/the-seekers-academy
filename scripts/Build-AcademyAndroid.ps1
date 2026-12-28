[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$BuildRoot,
    [Parameter(Mandatory)][string]$JavaHome,
    [Parameter(Mandatory)][string]$AndroidHome,
    [ValidateSet('Direct','Play')][string]$Channel = 'Direct',
    [ValidateRange(1,999999999)][int]$VersionCode = 2,
    [ValidatePattern('^\d{1,6}\.\d{1,6}\.\d{1,6}$')][string]$Version = '1.0.1',
    [string]$Keystore,
    [switch]$InitializeSigningKey,
    [string]$PreviousDescriptor,
    [ValidateSet('optional','mandatory')][string]$Policy = 'optional',
    [ValidateRange(1,999999999)][int]$MinimumVersionCode = 1,
    [string]$Notes = ''
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$root = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BuildRoot)
$inside = $repo.TrimEnd('\') + '\'
if ($root -eq $repo -or $root.StartsWith($inside,[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $root)) {
    throw 'Use a new build folder outside the checkout.'
}
if ($Channel -eq 'Direct') {
    if (-not $Keystore) { throw 'Provide the Owner-held keystore path.' }
    $Keystore = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Keystore)
    if ($Keystore.StartsWith($inside,[StringComparison]::OrdinalIgnoreCase)) { throw 'Keep the signing key in an encrypted folder outside Git.' }
    if ($VersionCode -gt 1 -and -not $PreviousDescriptor) { throw 'Provide the previous official release descriptor.' }
    if ($PreviousDescriptor) { $PreviousDescriptor = (Resolve-Path -LiteralPath $PreviousDescriptor).Path }
    if ($InitializeSigningKey -and ($VersionCode -ne 1 -or (Test-Path -LiteralPath $Keystore))) {
        throw 'Key initialization is allowed only for the first release, at a new path.'
    }
    if (-not $InitializeSigningKey -and -not (Test-Path -LiteralPath $Keystore -PathType Leaf)) {
        throw 'The Owner-held keystore is missing.'
    }
    if (($Policy -eq 'optional' -and $MinimumVersionCode -ne 1) -or
        ($Policy -eq 'mandatory' -and $MinimumVersionCode -lt 2) -or $MinimumVersionCode -gt $VersionCode -or $Notes.Length -gt 2000) {
        throw 'The minimum version code or notes conflict with the update policy.'
    }
}
$oldJava = $env:JAVA_HOME
$oldSdk = $env:ANDROID_HOME
$oldPath = $env:Path
try {
    $env:JAVA_HOME = (Resolve-Path -LiteralPath $JavaHome).Path
    $env:ANDROID_HOME = (Resolve-Path -LiteralPath $AndroidHome).Path
    $env:Path = (Join-Path $env:JAVA_HOME 'bin') + ';' + $oldPath
    $buildTools = Join-Path $env:ANDROID_HOME 'build-tools\36.0.0'
    $zipalign = Join-Path $buildTools 'zipalign.exe'
    $apksigner = Join-Path $buildTools 'apksigner.bat'
    if (-not (Test-Path (Join-Path $env:ANDROID_HOME 'platforms\android-36\android.jar')) -or
        -not (Test-Path $zipalign) -or -not (Test-Path $apksigner)) { throw 'Install Android SDK Platform 36 and Build Tools 36.0.0.' }
    $tools = Join-Path $root 'tools'
    $project = Join-Path $root 'project'
    & npm.cmd install --prefix $tools --save-exact '@bubblewrap/cli@1.24.1' '@bubblewrap/core@1.28.1'
    if ($LASTEXITCODE -ne 0) { throw 'Bubblewrap install failed.' }

    Push-Location $repo
    try {
        $variant = if ($Channel -eq 'Play') { 'play' } else { 'release' }
        & node scripts/android-generate.mjs $tools $project $variant $VersionCode $Version
        if ($LASTEXITCODE -ne 0) { throw 'Android project generation failed.' }
        Push-Location $project
        try {
            $task = if ($Channel -eq 'Play') { 'bundleRelease' } else { 'assembleRelease' }
            & .\gradlew.bat --no-daemon $task
            if ($LASTEXITCODE -ne 0) { throw 'Android build failed.' }
        } finally { Pop-Location }

        if ($Channel -eq 'Play') {
            Write-Output (Join-Path $project 'app\build\outputs\bundle\release\app-release.aab')
            return
        }
        if ($InitializeSigningKey) {
            if (Test-Path -LiteralPath $Keystore) { throw 'The signing path is already in use.' }
            & (Join-Path $env:JAVA_HOME 'bin\keytool.exe') -genkeypair -keystore $Keystore -storetype PKCS12 -alias academy-release -keyalg RSA -keysize 3072 -validity 10950 -dname 'CN=The Seeker Academy Android Release'
            if ($LASTEXITCODE -ne 0) { throw 'Signing key creation failed.' }
        }
        $unsigned = Join-Path $project 'app\build\outputs\apk\release\app-release-unsigned.apk'
        $aligned = Join-Path $root 'academy-aligned.apk'
        $signed = Join-Path $root 'academy.apk'
        & $zipalign -P 16 -f 4 $unsigned $aligned
        if ($LASTEXITCODE -ne 0) { throw 'APK alignment failed.' }
        & $zipalign -c -P 16 -v 4 $aligned
        if ($LASTEXITCODE -ne 0) { throw 'Could not verify APK alignment.' }
        & $apksigner sign --ks $Keystore --ks-key-alias academy-release --v4-signing-enabled false --out $signed $aligned
        if ($LASTEXITCODE -ne 0) { throw 'APK signing failed.' }
        & $zipalign -c -P 16 -v 4 $signed
        if ($LASTEXITCODE -ne 0) { throw 'Signed APK alignment verification failed.' }
        & $apksigner verify --verbose --print-certs $signed
        if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
        $policyFile = Join-Path $root 'release-policy.json'
        $rules = @{ minimumVersionCode=$MinimumVersionCode; policy=$Policy; publishedAt=[DateTime]::UtcNow.ToString('yyyy-MM-dd'); notes=$Notes }
        [System.IO.File]::WriteAllText($policyFile, ($rules | ConvertTo-Json -Compress), [System.Text.UTF8Encoding]::new($false))
        $output = Join-Path $repo 'public\downloads'
        $arguments = @('scripts/android-stage.mjs',$signed,$output,$policyFile)
        if ($PreviousDescriptor) { $arguments += $PreviousDescriptor }
        & node @arguments
        if ($LASTEXITCODE -ne 0) { throw 'APK and certificate staging failed.' }
        Copy-Item -LiteralPath (Join-Path $output 'academy-release.json') -Destination (Join-Path $root 'academy-release.json')
        Get-FileHash -Algorithm SHA256 -LiteralPath $signed
    } finally { Pop-Location }
} finally {
    $env:JAVA_HOME = $oldJava
    $env:ANDROID_HOME = $oldSdk
    $env:Path = $oldPath
}
