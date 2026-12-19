import { fixture, startChecklist } from './fixture.ts';

const f = await fixture();
try {
  const accountId = process.argv[2];
  if (accountId) {
    const result = await f.owner.query(`INSERT INTO kernel.memberships(tenant,actor,role)
      SELECT $1,id,'provider' FROM auth."user" WHERE id=$2`, [f.tenant, accountId]);
    if (!result.rowCount) throw new Error('Use the account ID shown after signing in locally');
  }
  const run = await startChecklist(f, accountId);
  const worker = f.as('local-worker');
  while (await f.kernel.advance(worker)) { /* Drain persisted work until the human handoff. */ }
  if (accountId) {
    console.log('Assigned a handoff to your local account. Task queue: /api/tenants/' + f.tenant + '/tasks');
  } else {
    const [task] = await f.kernel.assigned(f.as('technician'));
    console.log('Assigned to technician:', task.instructions);
    await f.kernel.complete(f.as('technician'), run, task.node);
    await f.kernel.advance(worker);
    console.log(JSON.stringify({ tenant: f.tenant, ...await f.kernel.inspect(f.as('designer'), run) }, null, 2));
  }
} finally {
  await f.close();
}
