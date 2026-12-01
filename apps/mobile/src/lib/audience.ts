import Constants from 'expo-constants';
export const appRole = Constants.expoConfig?.extra?.appRole as 'passenger' | 'driver';
export const appName = appRole === 'driver' ? 'Mobilidade Motorista' : 'Mobilidade Passageiro';
export const appScheme = Constants.expoConfig?.extra?.appScheme as string;
