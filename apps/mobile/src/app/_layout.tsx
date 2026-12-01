import '../lib/background-location';
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider } from "../lib/session";
import { NotificationsBridge } from '../components/NotificationsBridge';
import {appRole} from '../lib/audience';
import {DriverLocationProvider} from '../components/DriverLocationProvider';
export default function Layout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <DriverLocationProvider>
        {appRole==='driver'&&<NotificationsBridge />}
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: "#f6f7f2" },
            headerTintColor: "#22734f",
            headerTitleStyle: { fontWeight: "600" },
            headerShadowVisible: false,
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Protected guard={appRole==='driver'}>
            <Stack.Screen name="wallet" options={{ title: "Minha carteira" }} />
          </Stack.Protected>
          <Stack.Screen name="profile" options={{ title: "Meu perfil" }} />
          <Stack.Screen
            name="auth/reset"
            options={{ title: "Recuperar senha" }}
          />
          <Stack.Screen
            name="auth/callback"
            options={{ title: "Confirmar acesso" }}
          />
        </Stack>
        </DriverLocationProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
