import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Field, styles } from "./ui";
import {
  supabase,
  phoneAuthEnabled,
  validatePhone,
  isSupabase,
} from "../lib/supabase";
import { requestPhoneLink } from "../../../../packages/client/phone-link.mjs";
export function VerifiedPhone() {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!isSupabase || !phoneAuthEnabled) return null;
  async function submit() {
    setBusy(true);
    setError("");
    try {
      if (!supabase) throw new Error("Supabase não configurado.");
      if (!sent) {
        const sending = await requestPhoneLink(supabase, validatePhone(phone));
        setSent(sending);
        setMessage(
          sending
            ? "Código enviado por SMS."
            : "Este telefone já está verificado.",
        );
      } else {
        const { error } = await supabase.auth.verifyOtp({
          phone: validatePhone(phone),
          token: code,
          type: "phone_change",
        });
        if (error) throw error;
        setSent(false);
        setCode("");
        setMessage("Telefone de acesso verificado.");
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.card}>
      <Text style={styles.h2}>Telefone de acesso</Text>
      <Text style={styles.muted}>
        Verifique seu telefone para entrar por SMS. Este número é separado do
        contato de WhatsApp.
      </Text>
      <Field
        label="Telefone de acesso"
        value={phone}
        onChangeText={setPhone}
        editable={!sent}
        keyboardType="phone-pad"
        placeholder="+5511999999999"
      />
      {sent && (
        <Field
          label="Código SMS"
          value={code}
          onChangeText={setCode}
          autoComplete="one-time-code"
          keyboardType="number-pad"
          maxLength={10}
        />
      )}
      {error && <Text style={styles.error}>{error}</Text>}
      {message && <Text style={styles.muted}>{message}</Text>}
      <Button
        secondary
        title={
          busy ? "Aguarde…" : sent ? "Confirmar telefone" : "Enviar código"
        }
        disabled={busy}
        onPress={() => void submit()}
      />
      {sent && (
        <Button
          secondary
          title="Alterar telefone"
          onPress={() => {
            setSent(false);
            setCode("");
          }}
        />
      )}
    </View>
  );
}
