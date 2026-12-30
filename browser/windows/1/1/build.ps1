param([ValidateSet("x64","arm64")]$Arch="x64", [string]$Version="1.1.1.0")
$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$stage="$PSScriptRoot/out/$Arch"
if(Test-Path $stage){ Remove-Item -Recurse -Force $stage }
dotnet publish Desktop.csproj -c Release -r win-$Arch --self-contained true -o $stage
if($LASTEXITCODE){throw "publish"}
Copy-Item Logo*.png $stage
Remove-Item "$stage/Desktop.pdb" -ErrorAction SilentlyContinue
[xml]$doc=Get-Content AppxManifest.xml -Raw
$id=$doc.Package.Identity
$id.ProcessorArchitecture=$Arch
$id.Version=$Version
if ($env:STORE_NAME -or $env:STORE_PUBLISHER) {
    if (!$env:STORE_NAME -or !$env:STORE_PUBLISHER) {throw "Set both Store identity fields"}
    $id.Name=$env:STORE_NAME
    $id.Publisher=$env:STORE_PUBLISHER
}
$doc.Save("$stage/AppxManifest.xml")
$kit=Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" |
    Sort-Object FullName -Descending | Select-Object -First 1
if(!$kit){throw "Windows SDK MakeAppx missing"}
& $kit.FullName pack /o /d $stage /p "$PSScriptRoot/out/6590B-$Arch.msix"
if($LASTEXITCODE){throw "MakeAppx"}
