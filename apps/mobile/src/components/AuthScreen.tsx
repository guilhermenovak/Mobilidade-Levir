import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Field, styles } from "./ui";
import { useSession } from "../lib/session";
import { appRole,appName } from '../lib/audience';
import {
  supabase,
  configError,
  phoneAuthEnabled,
  validatePhone,
  authRedirect,
} from "../lib/supabase";
export function AuthScreen() {
  const { login, error, busy, message } = useSession();
  const [mode, setMode] = useState<
    "login" | "register" | "forgot" | "sms" | "verify"
  >("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const role = appRole;
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [phoneRegister, setPhoneRegister] = useState(false);
  const [working, setWorking] = useState(false);
  const [localError, setLocalError] = useState("");
  const [notice, setNotice] = useState("");
  const registration = mode === "register" || (mode === "sms" && phoneRegister);
  function change(value: typeof mode) {
    setMode(value);
    setLocalError("");
    setNotice("");
    setCode("");
  }
  async function submit() {
    setWorking(true);
    setLocalError("");
    setNotice("");
    try {
      if (!supabase) throw new Error(configError);
      if (mode === "login" || mode === "register")
        await login(
          email,
          password,
          mode === "register" ? { name, role } : undefined,
        );
      else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: authRedirect("reset"),
        });
        if (error) throw error;
        setNotice(
          "Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha.",
        );
      } else if (mode === "sms") {
        const { error } = await supabase.auth.signInWithOtp({
          phone: validatePhone(phone),
          options: {
            shouldCreateUser: phoneRegister,
            ...(phoneRegister ? { data: { name, role } } : {}),
          },
        });
        if (error) throw error;
        setMode("verify");
        setNotice("Digite o código recebido por SMS.");
      } else {
        const { error } = await supabase.auth.verifyOtp({
          phone: validatePhone(phone),
          token: code,
          type: "sms",
        });
        if (error) throw error;
      }
    } catch (err) {
      setLocalError((err as Error).message);
    } finally {
      setWorking(false);
    }
  }
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.brand}>mobilidade.</Text>
        <Text style={styles.eyebrow}>{appName}</Text>
        <Text style={styles.eyebrow}>SUA CONTA, SEUS CAMINHOS</Text>
        <Text style={styles.title}>
          {
            {
              login: "Entre na sua conta.",
              register: "Crie sua conta.",
              forgot: "Recupere seu acesso.",
              sms: "Acesso por telefone.",
              verify: "Confirme seu telefone.",
            }[mode]
          }
        </Text>
        <Text style={styles.muted}>
          {appRole === 'driver' ? 'Sua operação, suas chamadas e seus ganhos.' : 'Escolha seu destino e acompanhe sua viagem.'}
        </Text>
        <View style={styles.card}>
          {mode === "sms" && (
            <>
              <Button
                title="Já tenho uma conta por telefone"
                secondary={phoneRegister}
                onPress={() => setPhoneRegister(false)}
              />
              <Button
                title="Criar conta por telefone"
                secondary={!phoneRegister}
                onPress={() => setPhoneRegister(true)}
              />
            </>
          )}
          {registration && (
            <>
              <Field
                label="Seu nome"
                value={name}
                onChangeText={setName}
                maxLength={80}
              />
              <Text style={styles.muted}>
                {appRole === 'driver' ? 'Cadastro de motorista. Aguarde a aprovação da administração para receber corridas.' : 'Cadastro de passageiro.'}
              </Text>
            </>
          )}
          {["login", "register", "forgot"].includes(mode) && (
            <Field
              label="E-mail"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
          )}
          {["login", "register"].includes(mode) && (
            <Field
              label="Senha"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              maxLength={128}
            />
          )}
          {mode === "sms" && (
            <Field
              label="Telefone com código do país"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="+5511999999999"
            />
          )}
          {mode === "verify" && (
            <Field
              label="Código SMS"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              maxLength={10}
            />
          )}
          {!!(localError || error) && (
            <Text accessibilityRole="alert" style={styles.error}>
              {localError || error}
            </Text>
          )}
          {!!(notice || message) && (
            <Text style={styles.muted}>{notice || message}</Text>
          )}
          <Button
            disabled={busy || working || !!configError}
            title={
              busy || working
                ? "Aguarde…"
                : {
                    login: "Entrar",
                    register: "Criar conta",
                    forgot: "Enviar instruções",
                    sms: "Enviar código SMS",
                    verify: "Validar código",
                  }[mode]
            }
            onPress={() => void submit()}
          />
          {mode === "login" ? (
            <>
              <Button
                secondary
                title="Esqueci minha senha"
                onPress={() => change("forgot")}
              />
              <Button
                secondary
                title="Criar uma conta"
                onPress={() => change("register")}
              />
              {phoneAuthEnabled && (
                <Button
                  secondary
                  title="Entrar ou cadastrar por SMS"
                  onPress={() => change("sms")}
                />
              )}
            </>
          ) : (
            <Button
              secondary
              title="Voltar ao login"
              onPress={() => change("login")}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
