# Imported files with the instruments' names in the app's language (item L5l12 of docs/LEVE.md), in the real app:
# MuseScore Studio 4.7.6 started with [General] language=<lang> added to MuseScore4.ini for the run only (the line
# Preferences > General writes), File > Open (Ctrl+O) of each file, and Ctrl+S to <outDir>\<lang>\<file>.mscz. The
# converter (MuseScore4.exe -o) does not do: it saves the names in English with any language (it loads no
# translation). One fresh run of the app per file (tools/engine-probe/keys/play-real.ps1, which backs up the settings
# and the recent files and puts them back), keys only, with a screenshot after opening and after saving. The welcome
# screen is off, and a first save goes straight to the system's file dialog. For tools/leve/check-playback.mjs (part 16;
# part 18: Guitar Pro files and files of MuseScore 1, item L5l14).
# Usage: powershell -File tools/leve/import-names-real.ps1 <outDir> <file>,<file>,... [pt_BR]
param([string]$Out, [string]$List, [string]$lang = 'pt_BR')
$ErrorActionPreference = 'Stop'
$ini = @('[General]', "language=$lang",
         '[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0', 'checkForUpdate=false',
         '[project]', 'shouldAskSaveLocationType=false', 'lastUsedSaveLocationType=1',
         # A file of MuseScore 1 (item L5l14) opens without the migration window and without migrating, as the light
         # version opens it (ProjectMigrator: the answer "do not apply" kept, ProjectConfiguration::migrationOptions)
         'migration="[{\"migrationType\":\"Pre_3_6\",\"options\":{\"appVersion\":470,\"isApplyMigration\":false,\"isAskAgain\":false,\"isApplyLeland\":false,\"isApplyEdwin\":false,\"isRemapPercussion\":false}}]"')
$dir = Join-Path $Out $lang
New-Item -ItemType Directory -Force $dir | Out-Null
foreach ($file in ($List -split ',')) {
    $source = (Resolve-Path $file).Path
    $name = [IO.Path]::GetFileName($file)
    $run = Join-Path $dir "run-$name"
    if (Test-Path $run) { Remove-Item -Recurse -Force $run }
    New-Item -ItemType Directory -Force $run | Out-Null
    $target = Join-Path $dir "$name.mscz"
    if (Test-Path $target) { Remove-Item $target }
    $steps = "wait:6000 key:ctrl+o wait:3000 text:`"$($source -replace ' ', '%20')`" wait:500 key:enter wait:8000 shot:opened " +
             "key:ctrl+s wait:3000 text:`"$($target -replace ' ', '%20')`" wait:500 key:enter wait:4000 shot:saved"
    & "$PSScriptRoot\..\engine-probe\keys\play-real.ps1" none $run $steps -ini $ini *> "$run\run.log"
    "{0} written={1}" -f $name, (Test-Path $target)
}
