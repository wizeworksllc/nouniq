import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { Kernel } from '../src/kernel.ts';
import type { Definition } from '../src/definition.ts';

export const checklist: Definition = {
  nodes: [
    { id: 'start', type: 'start' },
    { id: 'prepare', type: 'setValue', key: 'checklist', value: 'equipment-handoff' },
    { id: 'verify', type: 'humanTask', assignee: 'technician', instructions: 'Verify that the equipment was received.' },
    { id: 'finish', type: 'end', outcome: 'Receipt verified' }
  ],
  edges: [{ from: 'start', to: 'prepare' }, { from: 'prepare', to: 'verify' }, { from: 'verify', to: 'finish' }]
};

// Development-only provisioning. Production application modules never receive the owner pool.
export async function fixture() {
  if (!process.env.DATABASE_URL || !process.env.FIXTURE_DATABASE_URL) throw new Error('Run with the local Compose dev service');
  const tenant = randomUUID();
  const app = new pg.Pool({ connectionString: process.env.DATABASE_URL, application_name: tenant });
  const owner = new pg.Pool({ connectionString: process.env.FIXTURE_DATABASE_URL });
  try {
    await owner.query("INSERT INTO kernel.workspaces(tenant,title,created_by,creation_key) VALUES($1,'Integration','designer',gen_random_uuid())",[tenant]);
    await owner.query(`INSERT INTO kernel.memberships SELECT $1,actor,role FROM (VALUES
      ('designer','designer'),('requester','initiator'),('technician','provider'),('peer','provider'),('local-worker','worker')
    ) AS m(actor,role)`, [tenant]);
  } catch (error) {
    await Promise.all([app.end(), owner.end()]);
    throw error;
  }
  const as = (actor: string) => ({ tenant, actor });
  return { tenant, app, owner, as, kernel: new Kernel(app), close: () => Promise.all([app.end(), owner.end()]) };
}

export async function startChecklist(f: Awaited<ReturnType<typeof fixture>>, assignee = 'technician') {
  const graph = { ...checklist, nodes: checklist.nodes.map(node => node.type === 'humanTask' ? { ...node, assignee } : node) };
  await f.kernel.saveDraft(f.as('designer'), 'handoff', graph);
  await f.kernel.publish(f.as('designer'), 'handoff', 1);
  return f.kernel.start(f.as('requester'), 'handoff', 1, 'first-handoff');
}
