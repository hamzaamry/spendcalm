import { sortOf, type Debt } from '../../src/engine/core';
import { useMoney } from '../../src/state/Store';
import { useUi } from '../../src/ui/Host';
import { Add, Chip, Empty, Head, Panel, Row, Txt, useFmt } from '../../src/ui/kit';
import { Baskets, JobRows, SalaryRow, Who } from '../../src/ui/money';
import { Screen } from '../../src/ui/Screen';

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
  const canSave = m.s.cards.some((c) => c.type === 'save');
  const add = (kind: 'in' | 'out' | 'save' | 'pot') =>
    kind === 'save' && !canSave ? ui.open('cardx', 'save') : ui.open('job', { kind });
  const jobs = (kind: 'in' | 'out' | 'save' | 'pot', title: string, none = '') => (
    <Panel>
      <Head title={title} right={<Add label="+ Add" onPress={() => add(kind)} />} />
      {kind === 'in' && <SalaryRow />}
      <JobRows kind={kind} />
      {!!none && !m.s.jobs.some((j) => sortOf(j) === kind) && <Empty>{none}</Empty>}
    </Panel>
  );
  return (
    <Screen
      top={
        <Txt w={600} s={31} accessibilityRole="header" style={{ letterSpacing: -1.1 }}>
          Plan
        </Txt>
      }
      sections={{
        id: 'plan',
        items: [
          { key: 'in', name: 'Arrives automatically', node: jobs('in', 'Arrives automatically') },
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
            node: jobs(
              'out',
              'Paid automatically',
              'Nothing yet. Add rent, a subscription, transport, anything.',
            ),
          },
          {
            key: 'save',
            name: 'Goes to savings',
            node: jobs(
              'save',
              'Goes to savings',
              canSave
                ? 'Nothing yet. Pick an amount and a goal, and it goes there by itself.'
                : 'Add a savings card first. Then money can go there by itself.',
            ),
          },
          {
            key: 'pot',
            name: 'Saved up for later bills',
            node: jobs(
              'pot',
              'Saved up for later bills',
              'Nothing yet. Good for bills that come every few months.',
            ),
          },
          { key: 'owe', name: 'I owe', node: <Debts dir="owe" /> },
          { key: 'owed', name: 'Owed to me', node: <Debts dir="owed" /> },
        ],
      }}
    />
  );
}
