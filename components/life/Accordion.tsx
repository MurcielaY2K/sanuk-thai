import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { useUiStore } from '../../store/uiStore';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

// A dropdown section: a [+] / [−] square, an emoji and a title; the body shows
// when it is open. The open/closed choice is remembered per section id.
export default function Accordion({ id, title, emoji, summary, color, defaultOpen = false, onEdit, editing, children }: {
  id: string;
  title: string;
  emoji: string;
  summary?: string;
  color: string;
  defaultOpen?: boolean;
  onEdit?: () => void;       // shows a ✎ button in the header
  editing?: boolean;
  children: React.ReactNode;
}) {
  const open = useUiStore(s => s.open[id] ?? defaultOpen);
  const setOpen = useUiStore(s => s.setOpen);
  return (
    <View style={[s.card, Platform.OS === 'web' ? { boxShadow: `0 3px 0 0 ${Colors.borderStrong}` } as any : {}]}>
      <View style={s.head}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${title}. ${open ? 'Collapse' : 'Expand'}`}
          accessibilityState={{ expanded: open }}
          aria-expanded={open}
          onPress={() => setOpen(id, !open)}
          activeOpacity={0.75}
          style={s.headMain}
        >
          <View style={[s.box, open && { backgroundColor: color }]}>
            <Text style={s.boxText}>{open ? '−' : '+'}</Text>
          </View>
          <Text style={s.emoji}>{emoji}</Text>
          <Text style={s.title} numberOfLines={1}>{title}</Text>
          {!!summary && <Text style={s.summary} numberOfLines={1}>{summary}</Text>}
        </TouchableOpacity>
        {onEdit && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Edit ${title}`}
            accessibilityState={{ selected: !!editing }}
            aria-pressed={!!editing}
            onPress={() => { if (!open) setOpen(id, true); onEdit(); }}
            activeOpacity={0.7}
            style={[s.edit, editing && { backgroundColor: color + '55' }]}
          >
            <Text style={s.editText}>✎</Text>
          </TouchableOpacity>
        )}
      </View>
      {open && <View style={s.body}>{children}</View>}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: Colors.card, borderRadius: 16, borderWidth: 2, borderColor: Colors.borderStrong, marginBottom: 3, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center' },
  headMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: 12, paddingRight: 6, minHeight: 56 },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: Colors.borderStrong, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  boxText: { color: Colors.text, fontSize: 20, lineHeight: 22, fontWeight: '800' },
  emoji: { fontSize: 20 },
  title: { flexShrink: 1, color: Colors.text, fontSize: 15, fontFamily: Fonts.body, fontWeight: '700' },
  summary: { flex: 1, textAlign: 'right', color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body },
  edit: { width: 40, height: 40, borderRadius: 10, marginRight: 8, alignItems: 'center', justifyContent: 'center' },
  editText: { color: Colors.textDim, fontSize: 17, fontWeight: '700' },
  body: { borderTopWidth: 2, borderTopColor: Colors.border, padding: 12, gap: 12, backgroundColor: Colors.bg },
});
