import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type TextInputProps } from 'react-native';
import { router } from 'expo-router';
import { Pill } from './Pill';
import { theme } from './theme';

export const T = StyleSheet.create({
  h1: { color: theme.colors.text, fontFamily: theme.font.extrabold, fontSize: 22 },
  h2: { color: theme.colors.text, fontFamily: theme.font.bold, fontSize: 15, marginTop: 14, marginBottom: 8 },
  body: { color: theme.colors.text, fontFamily: theme.font.medium, fontSize: 14 },
  muted: { color: theme.colors.muted, fontFamily: theme.font.regular, fontSize: 12 },
  label: { color: theme.colors.muted, fontFamily: theme.font.semibold, fontSize: 12, marginBottom: 5, marginTop: 10 },
  error: { color: theme.colors.warning, fontFamily: theme.font.medium, fontSize: 12, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});

export function Header({ title, back }: { title: string; back?: boolean }) {
  return (
    <View style={[T.row, { marginBottom: 12 }]}>
      {back && (
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ marginRight: 8 }} accessibilityLabel="Back">
          <ChevronLeft color={theme.colors.text} size={24} />
        </Pressable>
      )}
      <Text style={T.h1}>{title}</Text>
    </View>
  );
}

export function Field({ label, ...p }: TextInputProps & { label: string }) {
  return (
    <View>
      <Text style={T.label}>{label}</Text>
      <TextInput placeholderTextColor="rgba(179,174,211,0.5)" selectTextOnFocus {...p} style={s.input} />
    </View>
  );
}

export const toOptions = (xs: { id: string; name: string }[]) => xs.map((x) => ({ label: x.name, value: x.id }));
export function Choice<V extends string | number | null>({ label, value, options, onChange }: { label?: string; value: V; options: { label: string; value: V }[]; onChange: (v: V) => void }) {
  return (
    <View>
      {label && <Text style={T.label}>{label}</Text>}
      <View style={T.wrap}>
        {options.map((o) => <Pill key={String(o.value)} label={o.label} active={o.value === value} onPress={() => onChange(o.value)} />)}
      </View>
    </View>
  );
}

export function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={[T.row, { justifyContent: 'space-between', marginTop: 10 }]}>
      <Text style={T.body}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: theme.colors.purple, false: 'rgba(255,255,255,0.2)' }} thumbColor="#fff" />
    </View>
  );
}

export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Pressable style={s.backdrop} onPress={onClose} />
        <View style={s.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const DAYS = Array.from({ length: 31 }, (_, i) => ({ label: String(i + 1), value: i + 1 }));

const s = StyleSheet.create({
  input: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, borderWidth: 1, borderColor: theme.colors.glassBorder, color: theme.colors.text, fontFamily: theme.font.medium, fontSize: 15, paddingHorizontal: 12, paddingVertical: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { backgroundColor: '#1A1433', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 30, maxHeight: '85%', borderWidth: 1, borderColor: theme.colors.glassBorder },
});
