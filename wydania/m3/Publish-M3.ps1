param(
    [string]$Repository = (Join-Path $PSScriptRoot '..\..')
)

$ErrorActionPreference = 'Stop'
$Repository = (Resolve-Path -LiteralPath $Repository).Path
$expectedCommit = 'ed0e441c9cfdbc188dd4def61325fb26dd4689e0'
$description = Join-Path $PSScriptRoot 'M3-RELEASE.md'

if (-not (Test-Path -LiteralPath $description -PathType Leaf)) {
    throw 'Brak M3-RELEASE.md obok skryptu.'
}
$desiredMessage = (Get-Content -LiteralPath $description -Raw -Encoding UTF8).Trim()
if ([string]::IsNullOrWhiteSpace($desiredMessage)) {
    throw 'Opis taga m3 jest pusty.'
}

$actualCommit = & git -C $Repository rev-parse --verify "$expectedCommit^{commit}"
if ($LASTEXITCODE -ne 0 -or $actualCommit -ne $expectedCommit) {
    throw 'Repozytorium nie zawiera commita konczacego M3.'
}

$taggerName = & git -C $Repository config user.name
$nameStatus = $LASTEXITCODE
$taggerEmail = & git -C $Repository config user.email
if ($nameStatus -ne 0 -or $LASTEXITCODE -ne 0 -or
    [string]::IsNullOrWhiteSpace($taggerName) -or
    [string]::IsNullOrWhiteSpace($taggerEmail)) {
    throw 'Najpierw ustaw w Git wlasne user.name i user.email.'
}
if ("$taggerName $taggerEmail" -match '(?i)codex|openai') {
    throw 'Git ma ustawiona tozsamosc automatu. Ustaw wlasne user.name i user.email.'
}

# Zapamietaj zdalny obiekt przed aktualizacja. Lease chroni cudze zmiany taga.
$remoteRefs = & git -C $Repository ls-remote --tags origin 'refs/tags/m3' 'refs/tags/m3^{}'
if ($LASTEXITCODE -ne 0) { throw 'Nie udalo sie odczytac taga m3 z origin.' }
$remoteObject = ''
$remoteCommit = ''
foreach ($remoteRef in $remoteRefs) {
    if ($remoteRef -match '^([0-9a-f]{40})\s+refs/tags/m3$') {
        $remoteObject = $Matches[1]
    } elseif ($remoteRef -match '^([0-9a-f]{40})\s+refs/tags/m3\^\{\}$') {
        $remoteCommit = $Matches[1]
    }
}
if ($remoteObject) {
    if (-not $remoteCommit) { $remoteCommit = $remoteObject }
    if ($remoteCommit -ne $expectedCommit) {
        throw 'Zdalny tag m3 wskazuje inny commit. Skrypt go nie nadpisze.'
    }
}

& git -C $Repository show-ref --verify --quiet refs/tags/m3
$tagStatus = $LASTEXITCODE
if ($tagStatus -eq 0) {
    $actualTagCommit = & git -C $Repository rev-parse 'refs/tags/m3^{}'
    if ($LASTEXITCODE -ne 0 -or $actualTagCommit -ne $expectedCommit) {
        throw 'Istniejacy tag m3 wskazuje inny commit. Skrypt go nie nadpisze.'
    }
    $tagType = & git -C $Repository cat-file -t refs/tags/m3
    if ($LASTEXITCODE -ne 0) { throw 'Nie udalo sie odczytac typu taga m3.' }
    $tagContents = & git -C $Repository for-each-ref '--format=%(contents)' refs/tags/m3
    if ($LASTEXITCODE -ne 0) { throw 'Nie udalo sie odczytac opisu taga m3.' }
    $existingMessage = ($tagContents -join "`n").Trim()
    if ($tagType -ne 'tag' -or $existingMessage -cne $desiredMessage.Replace("`r`n", "`n")) {
        & git -C $Repository tag -f -a m3 $expectedCommit -F $description
        if ($LASTEXITCODE -ne 0) { throw 'Nie udalo sie zaktualizowac opisu taga m3.' }
    }
} elseif ($tagStatus -eq 1) {
    & git -C $Repository tag -a m3 $expectedCommit -F $description
    if ($LASTEXITCODE -ne 0) { throw 'Nie udalo sie utworzyc taga m3.' }
} else {
    throw 'Nie udalo sie sprawdzic lokalnego taga m3.'
}

& git -C $Repository push "--force-with-lease=refs/tags/m3:$remoteObject" origin refs/tags/m3
if ($LASTEXITCODE -ne 0) { throw 'Nie udalo sie wyslac taga m3 do origin.' }

$localObject = & git -C $Repository rev-parse refs/tags/m3
if ($LASTEXITCODE -ne 0) { throw 'Nie udalo sie odczytac obiektu taga m3.' }
$remoteTag = & git -C $Repository ls-remote --tags origin 'refs/tags/m3' 'refs/tags/m3^{}'
if ($LASTEXITCODE -ne 0 -or
    -not ($remoteTag | Where-Object { $_ -match "^$localObject\s+refs/tags/m3$" }) -or
    -not ($remoteTag | Where-Object { $_ -match "^$expectedCommit\s+refs/tags/m3(\^\{\})?$" })) {
    throw 'Nie udalo sie potwierdzic zaktualizowanego taga m3 na origin.'
}

Write-Output "m3 -> $expectedCommit"
Write-Output 'https://github.com/M-zielson/po2026/tree/m3'
