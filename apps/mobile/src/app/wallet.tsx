import { ScrollView, Text, View } from "react-native";
import { useSession, money } from "../lib/session";
import { styles } from "../components/ui";
export default function Wallet() {
  const { state } = useSession();
  if (!state || state.user.role !== "driver")
    return (
      <View style={styles.scroll}>
        <Text style={styles.muted}>
          Entre como motorista para acessar sua carteira.
        </Text>
      </View>
    );
  const sum = (
    key: "grossCents" | "commissionCents" | "rentalCents" | "netCents",
  ) => state.transactions.reduce((total, t) => total + t[key], 0);
  return (
    <ScrollView style={styles.safe} contentContainerStyle={styles.scroll}>
      <Text style={styles.title}>Cada valor, às claras.</Text>
      <Text style={styles.muted}>
        Demonstração sem cobrança ou saque real. Comissão provisória de 20% e
        aluguel limitado à diária (dia UTC).
      </Text>
      <View style={styles.card}>
        <Text style={styles.muted}>Saldo líquido simulado</Text>
        <Text style={[styles.value, { fontSize: 36, marginVertical: 16 }]}>
          {money(sum("netCents"))}
        </Text>
        {[
          ["Faturamento bruto", "grossCents"],
          ["Comissão", "commissionCents"],
          ["Aluguel retido", "rentalCents"],
        ].map(([label, key]) => (
          <View key={key} style={[styles.row, { paddingVertical: 10 }]}>
            <Text style={styles.muted}>{label}</Text>
            <Text>{money(sum(key as "grossCents"))}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.eyebrow}>EXTRATO DAS CORRIDAS</Text>
      {[...state.transactions].reverse().map((t) => (
        <View key={t.id} style={styles.card}>
          <Text style={styles.muted}>
            {new Date(t.createdAt).toLocaleString("pt-BR")}
          </Text>
          <Text style={styles.h2}>Líquido: {money(t.netCents)}</Text>
          <Text style={styles.muted}>
            Bruto {money(t.grossCents)} · Comissão {money(t.commissionCents)} ·
            Aluguel {money(t.rentalCents)}
          </Text>
        </View>
      ))}
      {!state.transactions.length && (
        <Text style={styles.muted}>
          Finalize uma corrida para ver os valores aqui.
        </Text>
      )}
    </ScrollView>
  );
}
