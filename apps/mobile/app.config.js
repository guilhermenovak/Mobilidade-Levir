const { mobileVariant } = require('./build-variants.cjs');
module.exports = ({ config }) => {
  const stage = process.env.EXPO_PUBLIC_APP_VARIANT || 'preview';
  const variant = mobileVariant(process.env.EXPO_PUBLIC_APP_ROLE || 'passenger', stage);
  const testflight = process.env.EXPO_PUBLIC_DISTRIBUTION_TARGET === 'testflight';
  if(testflight && (stage !== 'production' || (process.env.EAS_BUILD_PROFILE && !/^(passenger|driver)-testflight$/.test(process.env.EAS_BUILD_PROFILE))))
    throw new Error('TestFlight exige identificador definitivo e perfil específico de testes.');
  const production = /production/.test(process.env.EAS_BUILD_PROFILE || '') || stage === 'production';
  if (production && stage !== 'production') throw new Error('Perfil de produção exige EXPO_PUBLIC_APP_VARIANT=production.');
  if (production) {
    if (process.env.EXPO_PUBLIC_BACKEND !== "supabase")
      throw new Error("Build de produção exige Supabase configurado.");
    if (!testflight && (process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE || "demo") === "demo")
      throw new Error(
        "A Demo Key é exclusiva para protótipos. Configure os serviços de produção antes de gerar uma versão para lojas.",
      );
  }
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || config.extra?.eas?.projectId;
  const googleServicesFile = process.env[variant.role === 'driver' ? 'GOOGLE_SERVICES_JSON_DRIVER' : 'GOOGLE_SERVICES_JSON_PASSENGER']
    || (variant.role === 'driver' ? process.env.GOOGLE_SERVICES_JSON || config.android?.googleServicesFile : undefined);
  const androidConfig = {...config.android};
  delete androidConfig.googleServicesFile;
  const driver = variant.role === 'driver';
  const locationPlugin = ['expo-location', {
    locationWhenInUsePermission: driver
      ? 'Permita que Mobilidade Motorista use sua localização enquanto você estiver online para encontrar chamadas próximas e acompanhar corridas.'
      : 'Permita que Mobilidade Passageiro use sua localização para definir a origem da corrida.',
    locationAlwaysAndWhenInUsePermission: driver
      ? 'Permita que Mobilidade Motorista use sua localização enquanto você estiver online, inclusive com a tela bloqueada, para encontrar chamadas e acompanhar corridas.'
      : false,
    locationAlwaysPermission: false,
    isIosBackgroundLocationEnabled: driver,
    isAndroidBackgroundLocationEnabled: driver,
    isAndroidForegroundServiceEnabled: driver,
  }];
  if (
    projectId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      projectId,
    )
  )
    throw new Error(
      "EXPO_PUBLIC_EAS_PROJECT_ID inválido. Use o ID criado pelo Expo.",
    );
  return {
    ...config,
    name: variant.name + (testflight ? ' Beta' : ''),
    plugins: [...(config.plugins || []).filter(plugin=>(Array.isArray(plugin)?plugin[0]:plugin)!=='expo-location'), locationPlugin],
    scheme: variant.scheme,
    android: {
      ...androidConfig,
      ...(googleServicesFile ? {googleServicesFile} : {}),
      package: variant.applicationId,
      versionCode: 1,
    },
    ios: {
      ...config.ios,
      bundleIdentifier: variant.applicationId,
      config: {...config.ios?.config, usesNonExemptEncryption:false},
    },
    extra: { ...config.extra, appRole: variant.role, appName: variant.name, appScheme: variant.scheme, distributionTarget:testflight?'testflight':production?'store':'preview', ...(projectId ? { eas: { projectId } } : {}) },
  };
};
