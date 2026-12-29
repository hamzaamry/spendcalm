import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { sum } from '../../src/engine/core';
import { useMoney, useStore } from '../../src/state/Store';
import { useUpdate, useUpdatePhase } from '../../src/system/updates';
import { dayName, long, plural } from '../../src/ui/date';
import { mark } from '../../src/ui/Calm';
import { Deck } from '../../src/ui/Deck';
import { useUi } from '../../src/ui/Host';
import {
  Add,
  Chip,
  Circ,
  Empty,
  Head,
  Icon,
  Line,
  Mute,
  Num,
  Panel,
  Ring,
  Round,
  Row,
  Tap,
  Txt,
  useFmt,
} from '../../src/ui/kit';
import { Badge, Baskets, TxRow, Who } from '../../src/ui/money';
import { Screen } from '../../src/ui/Screen';
import { C } from '../../src/ui/theme';

/** The one number: what I can spend today. */
function Hero() {
  const m = useMoney();
  const { T, F, mask } = useFmt();
  const ui = useUi();
  const left = m.left();
  const allow = m.allow();
  const spent = m.spentToday();
  const days = m.days();
  const food = m.foodOnly();
  const free = m.free();
  const said =
    free < 0
      ? `${T(-free)} short this month`
      : spent > 0
        ? `You spent ${T(spent)} today`
        : 'Nothing spent yet today';
  const until = `${plural(days, 'day')} left${!left && free > 0 && days > 1 ? `, ${T(m.tomorrow())} a day from tomorrow` : ''}`;
  return (
    <Tap
      onPress={() => ui.open('how')}
      accessibilityLabel={
        mask
          ? `Safe to spend today, amounts hidden, ${plural(days, 'day')} left`
          : `Safe to spend today: ${T(left)} of ${T(allow)}. ${said}. ${until}`
      }
      accessibilityHint="Shows where this number comes from"
      style={{ backgroundColor: C.s1, borderRadius: 30, paddingVertical: 20, paddingHorizontal: 18 }}
    >
      <Line style={{ gap: 14 }}>
        <View style={{ flex: 1 }}>
          <Mute>Safe to spend today</Mute>
          <View style={{ marginTop: 2, marginBottom: 6, marginLeft: -2 }}>
            <Num v={left} s={F(left).length > 5 ? 44 : 60} u={0.32} />
          </View>
          <Txt w={free < 0 ? 600 : 400} c={free < 0 ? C.or : C.ink}>
            {said}
          </Txt>
          <Mute style={{ marginTop: 2 }}>{until}</Mute>
        </View>
        <View ref={mark('ring')} collapsable={false}>
          <Ring p={allow ? left / allow : 0} size={96}>
            <Txt
              w={600}
              s={19}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.1}
              style={{ maxWidth: 66 }}
            >
              {F(allow)}
            </Txt>
            <Mute s={11} maxFontSizeMultiplier={1.1}>
              TND a day
            </Mute>
          </Ring>
        </View>
      </Line>
      {food > 0 && free > 0 && (
        <Txt w={600} s={14} style={{ marginTop: 10 }}>
          {T(Math.min(food, free))} of your free money is only on{' '}
          {m.pool().find((c) => c.type === 'food')?.name}
        </Txt>
      )}
    </Tap>
  );
}

function UpdateRow() {
  const { phase, version } = useUpdate();
  const ui = useUi();
  const ready = phase === 'ready';
  const open = () => ui.open('update');
  if (!ready && phase !== 'available') return null;
  return (
    <Row
      left={
        <Circ>
          <Icon name="down" c={C.or} />
        </Circ>
      }
      title={ready ? 'Ready to install' : 'Update available'}
      sub={`spendcalm ${version}`}
      onPress={open}
      right={<Chip label={ready ? 'Install' : 'Update'} onPress={open} />}
    />
  );
}

function Attention() {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  return (
    <Panel>
      <Head title="Needs attention" />
      <UpdateRow />
      {m.salaryNear && (
        <Row
          left={
            <Circ>
              <Icon name="wal" c={C.gr} />
            </Circ>
          }
          title="Salary arrived?"
          sub="Tap to split the month"
          right={<Icon name="fwd" />}
          onPress={() => ui.open('payday')}
        />
      )}
      {m.s.chk && (
        <Row
          left={
            <Circ>
              <Icon name="wal" />
            </Circ>
          }
          title="Is the app still right?"
          sub="Compare it with your bank"
          right={<Icon name="fwd" />}
          onPress={() => ui.open('check')}
        />
      )}
      {m.s.debts
        .filter((d) => d.dir === 'owe' && d.left > 0)
        .map((d) => (
          <Row
            key={d.id}
            left={<Who n={d.name} />}
            title={`You owe ${d.name}`}
            sub={T(d.left)}
            onPress={() => ui.open('settle', d.id)}
            right={<Chip label="Pay" onPress={() => ui.open('settle', d.id)} />}
          />
        ))}
    </Panel>
  );
}

function Bills() {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const tile = { width: 128, backgroundColor: C.s2, borderRadius: 24, padding: 12 } as const;
  return (
    <Panel>
      <Head
        title="Bills set aside"
        right={<Add label="See all" onPress={() => router.navigate('/plan')} />}
      />
      <ScrollView
        horizontal
        scrollEnabled={!ui.lifted}
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -18, marginTop: 14 }}
        contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}
      >
        {m.s.jobs
          .filter((j) => j.kind === 'pot' || (j.kind === 'out' && !j.to && m.held(j) > 0))
          .map((j) => (
            <Tap key={j.id} onPress={() => ui.open('job', j.id)} style={tile}>
              <Badge j={j} bg={C.s3} />
              <Mute w={500} s={15} numberOfLines={1} style={{ marginTop: 16 }}>
                {j.name}
              </Mute>
              <Txt w={600} s={15.5} numberOfLines={1}>
                {T(m.held(j))}
              </Txt>
            </Tap>
          ))}
        <Tap
          onPress={() => ui.open('job')}
          style={{ ...tile, minHeight: 104, alignItems: 'center', justifyContent: 'center' }}
        >
          <Txt w={600}>+ Add</Txt>
        </Tap>
      </ScrollView>
    </Panel>
  );
}

const Two = ({ icon, label, onPress }: { icon: 'inw' | 'swap'; label: string; onPress: () => void }) => (
  <Tap
    onPress={onPress}
    style={{
      flex: 1,
      minHeight: 54,
      flexDirection: 'row',
      gap: 9,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 99,
      backgroundColor: C.s1,
    }}
  >
    <Icon name={icon} size={18} />
    <Txt w={600} s={15}>
      {label}
    </Txt>
  </Tap>
);

export default function Home() {
  const m = useMoney();
  const { act } = useStore();
  const ui = useUi();
  const d = m.s.date;
  const phase = useUpdatePhase();
  const update = phase === 'available' || phase === 'ready';
  const attention =
    update || m.salaryNear || m.s.chk || sum(m.s.debts, (x) => (x.dir === 'owe' ? x.left : 0)) > 0;
  return (
    <Screen
      top={
        <Line>
          <View style={{ flexShrink: 1 }}>
            <Mute>{dayName(d)}</Mute>
            <Txt w={600} s={26} style={{ letterSpacing: -1 }}>
              {long(d)}
            </Txt>
          </View>
          <Line style={{ gap: 8 }}>
            <Round
              icon={m.s.hide ? 'shut' : 'eye'}
              label={m.s.hide ? 'Show amounts' : 'Hide amounts'}
              onPress={() =>
                act((n) => {
                  n.s.hide = !n.s.hide;
                  return '';
                })
              }
            />
            <Round icon="gear" label="Settings" onPress={() => router.push('/settings')} />
          </Line>
        </Line>
      }
      sections={{
        id: 'home',
        items: [
          {
            key: 'cards',
            name: 'My cards',
            node: (
              <Deck
                onNew={() => ui.open('cardx')}
                onOpen={(c) => (c.type === 'save' ? router.navigate('/savings') : ui.open('card', c.id))}
              />
            ),
          },
          { key: 'today', name: 'Safe to spend today', node: <Hero /> },
          {
            key: 'two',
            name: 'Received and move',
            node: (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Two icon="inw" label="I received" onPress={() => ui.open('in')} />
                <Two icon="swap" label="Move money" onPress={() => ui.open('move')} />
              </View>
            ),
          },
          {
            key: 'baskets',
            name: 'My baskets',
            node: (
              <Panel>
                <Baskets title="My baskets" />
              </Panel>
            ),
          },
          attention && { key: 'attention', name: 'Needs attention', node: <Attention /> },
          { key: 'bills', name: 'Bills set aside', node: <Bills /> },
          {
            key: 'last',
            name: 'Last payments',
            node: (
              <Panel>
                <Head
                  title="Last payments"
                  right={<Add label="See all" onPress={() => router.push('/payments')} />}
                />
                <View style={{ marginTop: 6 }}>
                  {m.s.tx.slice(0, 3).map((t) => (
                    <TxRow key={t.id} t={t} />
                  ))}
                  {!m.s.tx.length && <Empty>Nothing yet. Tap + when you pay for something.</Empty>}
                </View>
              </Panel>
            ),
          },
        ],
      }}
    />
  );
}
