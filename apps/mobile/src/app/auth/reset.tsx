import { useState } from "react";
import { ScrollView, Text } from "react-native";
import { router } from "expo-router";
import { supabase, canResetPassword } from "../../lib/supabase";
import { Button, Field, styles } from "../../components/ui";
export default function Reset() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function save() {
    setBusy(true);
    setError("");
    try {
      if (!supabase) throw new Error("Supabase não configurado.");
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !canResetPassword(data.user?.id))
        throw new Error(
          "Link expirado ou ainda carregando. Abra o link recebido ou solicite uma nova recuperação.",
        );
      if (password.length < 8) throw new Error("Use pelo menos 8 caracteres.");
      if (password !== confirmation)
        throw new Error("As senhas precisam ser iguais.");
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await supabase.auth.signOut();
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <ScrollView style={styles.safe} contentContainerStyle={styles.scroll}>
      <Text style={styles.title}>
        {done ? "Senha atualizada." : "Nova senha."}
      </Text>
      {done ? (
        <>
          <Text style={styles.muted}>Entre novamente com sua nova senha.</Text>
          <Button title="Voltar ao login" onPress={() => router.replace("/")} />
        </>
      ) : (
        <>
          <Text style={styles.muted}>
            Abra o link de recuperação recebido por e-mail neste aparelho.
          </Text>
          <Field
            label="Nova senha"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            maxLength={128}
          />
          <Field
            label="Confirme a senha"
            value={confirmation}
            onChangeText={setConfirmation}
            secureTextEntry
            autoComplete="new-password"
            maxLength={128}
          />
          {error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
          <Button
            title={busy ? "Salvando…" : "Salvar nova senha"}
            disabled={busy}
            onPress={() => void save()}
          />
          <Button
            secondary
            title="Voltar ao login"
            onPress={() => router.replace("/")}
          />
        </>
      )}
    </ScrollView>
  );
}
