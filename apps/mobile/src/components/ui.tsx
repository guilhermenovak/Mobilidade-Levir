import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
export const colors = {
  background: "#f6f7f2",
  green: "#22734f",
  text: "#263c32",
  muted: "#86917b",
  line: "#e2e8da",
};
export function Button({
  title,
  onPress,
  secondary,
  disabled,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        (disabled || pressed) && { opacity: 0.5 },
      ]}
    >
      <Text style={[styles.buttonText, secondary && { color: colors.green }]}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 17 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#9ba78f"
        {...props}
        style={[styles.input, props.style]}
      />
    </View>
  );
}
export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 22, paddingBottom: 45 },
  brand: {
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -1,
    color: colors.green,
  },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 1.5,
    color: colors.muted,
    marginTop: 25,
    marginBottom: 10,
  },
  title: {
    fontSize: 27,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: colors.text,
    marginBottom: 12,
  },
  h2: { fontSize: 18, fontWeight: "700", color: colors.text, marginBottom: 14 },
  muted: { fontSize: 12, color: colors.muted, lineHeight: 20 },
  card: {
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: "#fff",
    marginTop: 18,
  },
  button: {
    backgroundColor: colors.green,
    padding: 16,
    borderRadius: 10,
    marginTop: 12,
    alignItems: "center",
  },
  secondary: {
    backgroundColor: "#edf3e7",
    borderWidth: 1,
    borderColor: "#dce7d2",
  },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 13 },
  label: { color: colors.text, fontSize: 12, marginBottom: 8 },
  input: {
    borderColor: colors.line,
    borderWidth: 1,
    backgroundColor: "#fff",
    borderRadius: 9,
    padding: 14,
    color: colors.text,
    fontSize: 14,
  },
  error: {
    color: "#b35a43",
    fontSize: 12,
    paddingVertical: 10,
    lineHeight: 19,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  value: { fontSize: 24, fontWeight: "700", color: colors.text },
  tabs: { flexDirection: "row", gap: 8, marginTop: 12, marginBottom: 10 },
  link: { color: colors.green, fontSize: 12, padding: 8, fontWeight: "600" },
  pill: {
    color: colors.green,
    fontSize: 11,
    backgroundColor: "#ecf3e6",
    padding: 8,
    borderRadius: 6,
    alignSelf: "flex-start",
    overflow: "hidden",
    marginBottom: 14,
  },
  route: { fontSize: 14, color: colors.text, marginBottom: 12, lineHeight: 22 },
  separator: { height: 1, backgroundColor: colors.line, marginVertical: 16 },
});
