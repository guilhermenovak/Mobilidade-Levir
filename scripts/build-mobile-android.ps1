param(
  [Parameter(Mandatory=$true)][ValidateSet('passenger','driver')][string]$Role,
  [ValidateSet('arm64-v8a','x86_64')][string]$Architecture='arm64-v8a'
)
$ErrorActionPreference='Stop'
$projectRoot=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$savedEnv=@{}
foreach($key in @('EXPO_PUBLIC_APP_ROLE','EXPO_PUBLIC_APP_VARIANT','EXPO_PUBLIC_DISTRIBUTION_TARGET','EAS_BUILD_PROFILE','ANDROID_HOME','GRADLE_USER_HOME','JAVA_HOME')) { $savedEnv[$key]=[Environment]::GetEnvironmentVariable($key,'Process') }
$mapped=$false
$initialPath=(Get-Location).Path
try {
  Set-Location -LiteralPath $projectRoot
  $env:EXPO_PUBLIC_APP_ROLE=$Role
  $env:EXPO_PUBLIC_APP_VARIANT='preview'
  $env:EXPO_PUBLIC_DISTRIBUTION_TARGET='preview'
  $env:EAS_BUILD_PROFILE="$Role-preview"
  $env:ANDROID_HOME=Join-Path $env:LOCALAPPDATA 'Android\Sdk'
  $env:GRADLE_USER_HOME=Join-Path $projectRoot '.gradle-cache'
  if(-not $env:JAVA_HOME) {
    $jdk=Get-ChildItem 'C:\Program Files\Eclipse Adoptium' -Directory -Filter 'jdk-17*' | Select-Object -First 1
    if(-not $jdk) {throw 'Configure JAVA_HOME com um JDK 17.'}
    $env:JAVA_HOME=$jdk.FullName
  }
  & node scripts/prepare-windows-codegen.mjs
  if($LASTEXITCODE -ne 0) {throw 'Falha na preparação do Codegen.'}
  & node scripts/mobile.mjs $Role prebuild --platform android --no-install
  if($LASTEXITCODE -ne 0) {throw 'O prebuild Expo falhou.'}
  $mapping=subst
  if(($mapping -match '^M:') -or (Test-Path 'M:\')) {throw 'A unidade M: já está em uso.'}
  & subst.exe M: $projectRoot
  if($LASTEXITCODE -ne 0) {throw 'Falha ao criar o caminho temporário.'}
  $mapped=$true
  Set-Location 'M:\apps\mobile\android'
  & .\gradlew.bat :app:assembleRelease --no-daemon --max-workers=2 '-Dorg.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m' "-PreactNativeArchitectures=$Architecture" '-Pandroid.cmakeVersion=4.1.0' '-Pexpo.android.cmakeObjectPathMax=240' --init-script 'M:\.gradle-cache\normalize-codegen.init.gradle'
  if($LASTEXITCODE -ne 0) {throw "A compilação Android de $Role falhou."}
  Set-Location -LiteralPath $projectRoot
  $apk=Join-Path $projectRoot 'apps/mobile/android/app/build/outputs/apk/release/app-release.apk'
  $tools=Join-Path $env:ANDROID_HOME 'build-tools/37.0.0'
  & (Join-Path $tools 'apksigner.bat') verify $apk
  if($LASTEXITCODE -ne 0) {throw 'Assinatura do APK inválida.'}
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip=[System.IO.Compression.ZipFile]::OpenRead($apk)
  try {
    $entry=$zip.GetEntry('assets/app.config')
    if(-not $entry) {throw 'O APK não contém a configuração Expo.'}
    $reader=[System.IO.StreamReader]::new($entry.Open())
    try {$manifest=$reader.ReadToEnd() | ConvertFrom-Json} finally {$reader.Dispose()}
    if($manifest.extra.appRole -ne $Role) {throw 'O perfil gravado no APK não corresponde ao solicitado.'}
    $suffix=if($Role -eq 'driver') {'motorista'} else {'passageiro'}
    $expectedId="com.mobilidade.levir.$suffix.preview"
    if($manifest.android.package -ne $expectedId) {throw 'Identificador Android incorreto no APK.'}
  } finally {$zip.Dispose()}
  $badging=& (Join-Path $tools 'aapt.exe') dump badging $apk
  if($LASTEXITCODE -ne 0 -or -not ($badging -match "package: name='$expectedId'")) {throw 'O manifesto Android não corresponde ao perfil.'}
  if(-not ($badging -match "native-code: '$Architecture'")) {throw 'A arquitetura do APK não corresponde à solicitada.'}
  $artifactDir=Join-Path $projectRoot 'artifacts/android'
  New-Item -ItemType Directory -Path $artifactDir -Force | Out-Null
  $architectureLabel=if($Architecture -eq 'arm64-v8a') {'arm64'} else {$Architecture}
  $destination=Join-Path $artifactDir "Mobilidade-$suffix-teste-$architectureLabel.apk"
  Copy-Item -LiteralPath $apk -Destination $destination -Force
  $hash=Get-FileHash -LiteralPath $destination -Algorithm SHA256
  [pscustomobject]@{Role=$Role;App=$manifest.name;Package=$expectedId;Artifact=$destination;Bytes=(Get-Item -LiteralPath $destination).Length;SHA256=$hash.Hash} | ConvertTo-Json
} finally {
  Set-Location -LiteralPath $initialPath
  if($mapped) {
    $mapping=subst
    $expected="M:\: => $projectRoot"
    if($mapping -contains $expected) { & subst.exe M: /D }
  }
  foreach($key in $savedEnv.Keys) {[Environment]::SetEnvironmentVariable($key,$savedEnv[$key],'Process')}
}
