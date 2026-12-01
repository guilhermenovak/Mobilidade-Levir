import { useState } from "react";
import { ScrollView, Text } from "react-native";
import { useSession } from "../lib/session";
import { Button, Field, styles } from "../components/ui";
import { router } from "expo-router";
import { VerifiedPhone } from "../components/VerifiedPhone";
import { PushSettings } from '../components/PushSettings';
import {DriverDocuments} from '../components/DriverDocuments';
export default function Profile() {
  const { state, error, busy, mutate, logout } = useSession();
  const [name, setName] = useState(state?.user.name || "");
  const [phone, setPhone] = useState(state?.user.phone || "");
  const [saved, setSaved] = useState(false);
  if (!state) return <Text style={styles.muted}>Entre na sua conta.</Text>;
  return (
    <ScrollView style={styles.safe} contentContainerStyle={styles.scroll}>
      <Text style={styles.title}>Seu espaço.</Text>
      <Text style={[styles.muted, { marginBottom: 25 }]}>
        {state.user.email}
      </Text>
      <Field label="Nome" value={name} onChangeText={setName} maxLength={80} />
      <Field
        label="WhatsApp com código do país"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="5511999999999"
        maxLength={20}
      />
      <Text style={styles.muted}>
        Compartilhado com a outra pessoa após o aceite da corrida.
      </Text>
      {error && <Text style={styles.error}>{error}</Text>}
      {saved && !error && <Text style={styles.muted}>Perfil atualizado.</Text>}
      <Button
        title="Salvar perfil"
        disabled={busy}
        onPress={() => {
          void mutate("/profile", "PATCH", { name, phone }).then((success) =>
            setSaved(success),
          );
        }}
      />
      <Button
        secondary
        title="Sair da conta"
        onPress={() => {
          void logout().then(() => router.replace("/"));
        }}
      />
      <VerifiedPhone />
      {state.user.role==='driver'&&<DriverDocuments key={state.user.id}/>}
      <PushSettings />
    </ScrollView>
  );
}
