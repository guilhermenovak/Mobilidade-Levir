import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "../lib/session";
import { Button, Field, styles } from "./ui";
import {appRole,appName} from '../lib/audience';
export function DemoAuthScreen() {
  const { login, error, busy } = useSession();
  const [email, setEmail] = useState(appRole==='driver'?'motorista@demo.local':'passageiro@demo.local');
  const [password, setPassword] = useState("demo1234");
  const [register, setRegister] = useState(false);
  const [name, setName] = useState("");
  const role = appRole;
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
      >
        <Text style={styles.brand}>mobilidade.</Text>
        <Text style={styles.eyebrow}>{appName}</Text>
        <Text style={styles.eyebrow}>CONECTANDO CAMINHOS</Text>
        <Text style={styles.title}>
          {register ? "Crie sua conta." : "Seu próximo destino começa aqui."}
        </Text>
        <Text style={styles.muted}>
          Demonstração local · sem cobranças reais.
        </Text>
        <View style={styles.card}>
          {register && (
            <>
              <Field label="Nome" value={name} onChangeText={setName} />
            </>
          )}
          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Field
            label="Senha"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          {error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
          <Button
            title={busy ? "Aguarde…" : register ? "Criar conta" : "Entrar"}
            disabled={busy || (register && !name.trim())}
            onPress={() =>
              void login(email, password, register ? { name, role } : undefined)
            }
          />
          <Button
            secondary
            title={register ? "Já tenho uma conta" : "Criar uma conta"}
            onPress={() => setRegister(!register)}
          />
        </View>
        <Button
          secondary
          title={`Preencher conta de ${appRole==='driver'?'motorista':'passageiro'}`}
          onPress={() => {
            setEmail(appRole==='driver'?'motorista@demo.local':'passageiro@demo.local');
            setPassword("demo1234");
            setRegister(false);
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
