import type { Debt } from '../../src/engine/core';
import { useMoney } from '../../src/state/Store';
import { useUi } from '../../src/ui/Host';
import { Add, Chip, Empty, Head, Line, Panel, Row, Txt, useFmt } from '../../src/ui/kit';
import { Baskets, JobRows, Who } from '../../src/ui/money';
import { Screen } from '../../src/ui/Screen';
import { C } from '../../src/ui/theme';

function Debts({ dir }: { dir: Debt['dir'] }) {
  const m = useMoney();
  const { T } = useFmt();
  const ui = useUi();
  const xs = m.s.debts.filter((d) => d.dir === dir && d.left > 0);
  const owe = dir === 'owe';
  return (
    <Panel>
      <Head
        title={owe ? 'I owe' : 'Owed to me'}
        right={<Add label="+ Add" onPress={() => ui.open('debt', dir)} />}
      />
      {xs.map((d) => (
        <Row
          key={d.id}
          left={<Who n={d.name} />}
          title={d.name}
          sub={`${T(d.left)} left of ${T(d.total)}`}
          onPress={() => ui.open('settle', d.id)}
          right={<Chip label={owe ? 'Pay' : 'Got it back'} onPress={() => ui.open('settle', d.id)} />}
        />
      ))}
      {!xs.length && <Empty>{owe ? 'Nothing to pay back.' : 'Nobody owes you.'}</Empty>}
    </Panel>
  );
}

export default function Plan() {
  const m = useMoney();
  const ui = useUi();
  const has = (k: string) => m.s.jobs.some((j) => j.kind === k);
  return (
    <Screen
      top={
        <Line>
          <Txt w={600} s={31} accessibilityRole="header" style={{ letterSpacing: -1.1 }}>
            Plan
          </Txt>
          <Add label="+ Automatic" bg={C.s1} onPress={() => ui.open('job')} />
        </Line>
      }
      sections={{
        id: 'plan',
        items: [
          {
            key: 'baskets',
            name: 'Baskets',
            node: (
              <Panel>
                <Baskets title="Baskets" />
              </Panel>
            ),
          },
          {
            key: 'out',
            name: 'Paid automatically',
            node: (
              <Panel>
                <Head title="Paid automatically" />
                {has('out') ? (
                  <JobRows kind="out" />
                ) : (
                  <Empty>Nothing yet. Add rent, a subscription, transport, anything.</Empty>
                )}
              </Panel>
            ),
          },
          {
            key: 'pot',
            name: 'Saved up for later bills',
            node: (
              <Panel>
                <Head title="Saved up for later bills" />
                {has('pot') ? (
                  <JobRows kind="pot" />
                ) : (
                  <Empty>Nothing yet. Good for bills that come every few months.</Empty>
                )}
              </Panel>
            ),
          },
          { key: 'owe', name: 'I owe', node: <Debts dir="owe" /> },
          { key: 'owed', name: 'Owed to me', node: <Debts dir="owed" /> },
        ],
      }}
    />
  );
}
