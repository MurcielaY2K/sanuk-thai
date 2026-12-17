import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Screen, Card, Bar, Btn, SectionTitle } from '../life/ui';
import Accordion from '../life/Accordion';
import TasksSection from '../modules/TasksSection';
import ModuleEdit from '../modules/ModuleEdit';
import AddTracker from '../modules/AddTracker';
import ThaiModule from '../modules/ThaiModule';
import DogsModule from '../modules/DogsModule';
import TrackerModule from '../modules/TrackerModule';
import { SleepModule, MoveModule, AlcoholModule, WeightModule, MoodModule } from '../modules/BodyModules';
import { SpendingModule, SavingsModule } from '../modules/MoneyModules';
import type { Accent } from '../modules/shared';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import { AttrId, ModuleView, modulesIn, LifeState, Stat } from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

const MOODS = ['😞', '😕', '😐', '🙂', '😄'];

// The little text on a section's header while it is closed.
function summaryFor(life: LifeState, stats: Stat[], m: ModuleView, today: string): string {
  const val = (id: string) => stats.find(x => x.id === id)?.value ?? '';
  switch (m.kind) {
    case 'thai': return val('lessons');
    case 'sleep': return val('sleep');
    case 'move': return val('move');
    case 'alcohol': return val('alcohol');
    case 'weight': {
      const w = Object.entries(life.health).filter(([, v]) => v.weightKg !== undefined).sort(([a], [b]) => (a < b ? 1 : -1))[0];
      return w ? `${w[1].weightKg} kg` : '–';
    }
    case 'mood': { const v = life.health[today]?.mood; return v ? MOODS[v - 1] : '–'; }
    case 'spending': return val('budget');
    case 'savings': return val('savings');
    case 'dogs': return life.dogs.length ? `${life.dogs.length} dog${life.dogs.length === 1 ? '' : 's'} · ${val('walks')}` : 'add a dog';
    default: return val(`t:${m.id}`);
  }
}

function ModuleBody({ mod, accent }: { mod: ModuleView; accent: Accent }) {
  switch (mod.kind) {
    case 'thai': return <ThaiModule accent={accent} />;
    case 'sleep': return <SleepModule accent={accent} />;
    case 'move': return <MoveModule accent={accent} />;
    case 'alcohol': return <AlcoholModule accent={accent} />;
    case 'weight': return <WeightModule accent={accent} />;
    case 'mood': return <MoodModule accent={accent} />;
    case 'spending': return <SpendingModule accent={accent} />;
    case 'savings': return <SavingsModule accent={accent} />;
    case 'dogs': return <DogsModule accent={accent} />;
    default: return <TrackerModule id={mod.id} accent={accent} />;
  }
}

export default function AttributeTab({ attr }: { attr: AttrId }) {
  const { life, today, attrs, stats } = useLife();
  const a = attrs.find(x => x.attr.id === attr)!;
  const accent: Accent = { color: a.attr.color, dark: a.attr.dark };
  const [editing, setEditing] = useState<string | null>(null);
  const hidden = modulesIn(life, attr, true).filter(m => m.hidden);
  const trend = a.trend;

  return (
    <Screen
      title={a.attr.label}
      emoji={a.attr.emoji}
      color={a.attr.dark}
      subtitle={`LV ${a.level} · score ${a.score ?? '–'}${trend ? (trend > 0 ? ` · ▲${trend}` : ` · ▼${-trend}`) : ''} · ${a.attr.blurb}`}
    >
      <Card color={a.attr.color + '22'} style={{ borderColor: a.attr.dark }}>
        <View style={s.row}>
          <Text style={[s.lv, { color: a.attr.dark }]}>LV {a.level}</Text>
          <View style={{ flex: 1, gap: 5 }}>
            <View style={s.between}><Text style={s.small}>{a.xp} XP</Text><Text style={s.small}>{Math.round(a.levelPct * 100)}/100</Text></View>
            <Bar pct={a.levelPct} color={a.attr.color} height={10} />
          </View>
        </View>
        {a.decay > 0 && (
          <Text style={[s.small, { color: Colors.wrong, fontWeight: '700' }]}>
            ⚠ −{a.decay} XP from {a.missed} missed day{a.missed === 1 ? '' : 's'} (last 30 days){a.idleDays > 0 ? ` · ${a.idleDays} idle in a row — each one costs more` : ''}. {a.idleDays > 0 ? 'Do something here today to stop it growing.' : 'Keep it up — nothing more is lost while you keep going.'}
          </Text>
        )}
        <Text style={s.small}>
          {a.tasks.total ? `${a.tasks.done} of ${a.tasks.total} tasks done today` : 'No tasks today'} · score {a.score ?? '–'}/100
          {trend !== null ? ` · ${trend > 0 ? `up ${trend}` : trend < 0 ? `down ${-trend}` : 'unchanged'} on the 7 days before` : ''}
        </Text>
      </Card>

      <Accordion id={`tasks:${attr}`} title="Daily tasks" emoji="✅" color={a.attr.color} defaultOpen summary={`${a.tasks.done}/${a.tasks.total} today`}>
        <TasksSection attr={attr} accent={accent} />
      </Accordion>

      {a.modules.map(mod => (
        <Accordion
          key={mod.id}
          id={mod.id}
          title={mod.title}
          emoji={mod.emoji}
          color={a.attr.color}
          summary={summaryFor(life, stats, mod, today)}
          editing={editing === mod.id}
          onEdit={() => setEditing(e => (e === mod.id ? null : mod.id))}
        >
          {editing === mod.id && <ModuleEdit mod={mod} accent={accent} onDone={() => setEditing(null)} />}
          <ModuleBody mod={mod} accent={accent} />
        </Accordion>
      ))}

      <Accordion id={`add:${attr}`} title="Add a tracker" emoji="➕" color={a.attr.color} summary="your own numbers">
        <AddTracker attr={attr} accent={accent} />
      </Accordion>

      {hidden.length > 0 && (
        <View style={{ gap: 8 }}>
          <SectionTitle>HIDDEN HERE</SectionTitle>
          {hidden.map(h => (
            <View key={h.id} style={s.hiddenRow}>
              <Text style={s.hiddenName}>{h.emoji}  {h.title}</Text>
              <Btn small label="SHOW" accessibilityLabel={`Show ${h.title}`} color={a.attr.color} onPress={() => useLifeStore.getState().setModuleHidden(h.id, false)} />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  lv: { fontSize: 26, fontFamily: Fonts.hud },
  small: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body, lineHeight: 17 },
  hiddenRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.card, borderRadius: 12, borderWidth: 2, borderColor: Colors.border, padding: 10, gap: 10 },
  hiddenName: { color: Colors.textDim, fontSize: 14, fontFamily: Fonts.body, fontWeight: '600' },
});
