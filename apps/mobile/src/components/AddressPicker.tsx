import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { searchPlaces } from "../lib/maps";
import type { Place } from "../lib/session";
import { Button, Field, styles, colors } from "./ui";

export function AddressPicker({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const version = useRef(0);
  useEffect(
    () => () => {
      version.current++;
      pending.current?.abort();
    },
    [],
  );
  function cancel() {
    version.current++;
    pending.current?.abort();
    pending.current = null;
    setOpen(false);
    setBusy(false);
  }
  function edit() {
    setQuery(value?.label || "");
    setResults([]);
    setError("");
    setSearched(false);
    setOpen(true);
  }
  function changeQuery(text: string) {
    version.current++;
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setQuery(text);
    setResults([]);
    setSearched(false);
    setError("");
  }
  async function search() {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const current = ++version.current;
    setBusy(true);
    setError("");
    setResults([]);
    try {
      const found = await searchPlaces(query, { signal: controller.signal });
      if (current === version.current) {
        setResults(found);
        setSearched(true);
      }
    } catch (err) {
      if (current === version.current && !controller.signal.aborted)
        setError((err as Error).message);
    } finally {
      if (current === version.current) setBusy(false);
    }
  }
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={edit}
        style={[
          styles.input,
          {
            opacity: disabled ? 0.5 : 1,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          },
        ]}
      >
        <Text
          style={{
            flex: 1,
            color: value ? colors.text : colors.muted,
            fontSize: 13,
            lineHeight: 20,
          }}
        >
          {value?.label || "Buscar e selecionar um endereço"}
        </Text>
        <Text style={{ color: colors.green, fontSize: 12 }}>
          {value ? "Alterar" : "Buscar"}
        </Text>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={cancel}>
        <SafeAreaView style={styles.safe}>
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.title}>{label}</Text>
            <Text style={[styles.muted, { marginBottom: 20 }]}>
              Digite o endereço com cidade e selecione um dos resultados.
            </Text>
            <Field
              label="Endereço ou local"
              value={query}
              onChangeText={changeQuery}
              autoFocus
              autoComplete="street-address"
              returnKeyType="search"
              maxLength={160}
              onSubmitEditing={() => {
                if (query.trim().length >= 3) void search();
              }}
            />
            <Button
              title={busy ? "Buscando…" : "Buscar endereço"}
              disabled={busy || query.trim().length < 3}
              onPress={() => void search()}
            />
            {busy && (
              <ActivityIndicator
                style={{ marginTop: 20 }}
                color={colors.green}
              />
            )}
            {error && (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            )}
            {!busy && searched && !results.length && (
              <Text style={[styles.muted, { marginTop: 20 }]}>
                Nenhum endereço encontrado. Inclua o nome da cidade.
              </Text>
            )}
            {results.map((place, index) => (
              <Pressable
                accessibilityRole="button"
                key={`${place.lat}-${place.lng}-${index}`}
                style={styles.card}
                onPress={() => {
                  onChange({
                    lat: place.lat,
                    lng: place.lng,
                    label: place.label,
                  });
                  cancel();
                }}
              >
                <Text style={styles.route}>{place.label}</Text>
                <Text style={{ color: colors.green, fontSize: 12 }}>
                  Selecionar este endereço →
                </Text>
              </Pressable>
            ))}
            <Text style={{ color: "#5e5e5e", fontSize: 14, fontWeight: "400", marginTop: 20 }}>
              Google Maps
            </Text>
            <Text style={styles.muted}>
              Uso de teste sujeito à cota da Demo Key.
            </Text>
            <Button secondary title="Voltar sem alterar" onPress={cancel} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}
