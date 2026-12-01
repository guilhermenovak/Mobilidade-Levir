import { Text, View } from "react-native";
import { Link } from "expo-router";
import { styles } from "../../components/ui";
import { useSession } from "../../lib/session";
export default function Callback() {
  const { error } = useSession();
  return (
    <View style={styles.scroll}>
      <Text style={styles.title}>Confirmação de acesso</Text>
      <Text style={styles.muted}>
        Seu link está sendo processado. Após confirmar o cadastro, entre na sua
        conta.
      </Text>
      {error && <Text style={styles.error}>{error}</Text>}
      <Link href="/" replace style={styles.link}>
        Ir para o aplicativo
      </Link>
    </View>
  );
}
