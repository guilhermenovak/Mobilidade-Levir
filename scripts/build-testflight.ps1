param([Parameter(Mandatory=$true)][ValidateSet('passenger','driver')][string]$Role)
$ErrorActionPreference='Stop'
$taskRoot=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$previousDirectory=(Get-Location).Path
try {
  Set-Location -LiteralPath (Join-Path $taskRoot 'apps/mobile')
  & npx.cmd eas-cli@latest build --platform ios --profile "$Role-testflight"
  if($LASTEXITCODE -ne 0) {throw 'A build não foi concluída. Confira a autenticação e as credenciais Apple no terminal.'}
} finally {Set-Location -LiteralPath $previousDirectory}
