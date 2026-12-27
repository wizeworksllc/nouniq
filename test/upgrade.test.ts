import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFile,readdir } from 'node:fs/promises';
import pg from 'pg';
import { Kernel } from '../src/kernel.ts';
import { checklist } from '../scripts/fixture.ts';

test('a waiting pre-intake task resumes with its original publication after upgrading', async () => {
  const ownerUrl = process.env.FIXTURE_DATABASE_URL, appUrl = process.env.DATABASE_URL;
  if (!ownerUrl || !appUrl) throw Error('Run using the isolated Compose test project');
  const name = 'nouniq_upgrade_' + randomUUID().replaceAll('-','');
  const connection = (url:string) => {
    const config = new URL(url);
    config.pathname = '/' + name;
    return { connectionString:config.toString() };
  };
  const admin = new pg.Client({connectionString:ownerUrl});
  await admin.connect();
  const owner = new pg.Pool(connection(ownerUrl)), app = new pg.Pool(connection(appUrl));
  let created = false;
  try {
    await admin.query('CREATE DATABASE '+name);
    created = true;
    const apply = async (file:string) => owner.query(await readFile(new URL('../db/'+file,import.meta.url),'utf8'));
    for (const file of ['001-kernel.sql','002-workspaces.sql','003-deliveries.sql']) await apply(file);
    const tenant = randomUUID(), run = randomUUID();
    const as = (actor:string) => ({tenant,actor});
    const graph = JSON.stringify(checklist);
    await owner.query(`INSERT INTO kernel.memberships VALUES($1,'requester','initiator'),($1,'technician','provider'),
      ($1,'designer','designer'),($1,'local-worker','worker')`,[tenant]);
    await owner.query("INSERT INTO kernel.drafts(tenant,definition,revision,graph) VALUES($1,'handoff',1,$2)",[tenant,graph]);
    await owner.query("INSERT INTO kernel.versions(tenant,definition,version,graph) VALUES($1,'handoff',1,$2)",[tenant,graph]);
    await owner.query(`INSERT INTO kernel.runs(tenant,run,definition,version,started_by,command,node,state)
      VALUES($1,$2,'handoff',1,'requester','legacy','verify','waiting')`,[tenant,run]);
    await owner.query(`INSERT INTO kernel.tasks(tenant,run,node,assignee,instructions)
      VALUES($1,$2,'verify','technician','Verify receipt')`,[tenant,run]);
    for (const file of ['004-intake.sql','005-task-assignment.sql','006-clarifications.sql','007-workflow-services.sql','008-intake-drafts.sql','009-handoff-notes.sql','010-organization-routing.sql','011-service-directory.sql','012-workflow-coordination.sql','013-entra-provisioning.sql','014-schedules.sql','015-assignment-notices.sql','016-inbound-email.sql','017-source-signals.sql','018-outbound-webhooks.sql','019-triage-instructions.sql','020-working-deadlines.sql','021-general-drafts.sql','022-request-priority.sql','023-invitation-management.sql','024-related-services.sql','025-request-withdrawal.sql','026-team-capacity.sql','027-workspace-access.sql','028-source-limits.sql','029-member-roles.sql','030-source-diagnostics.sql','031-mail-review.sql','032-one-time-schedules.sql','033-noun-schemas.sql','034-pending-source-signals.sql']) await apply(file);
    const child='Transferred · Source child · 1',parent='Transferred',issuer=randomUUID();
    const bundleGraph=JSON.stringify({nodes:[{id:'s',type:'start'},{id:'c',type:'children',workflows:[{definition:child,version:1}]},{id:'e',type:'end',outcome:'Done'}],edges:[{from:'s',to:'c'},{from:'c',to:'e'}]});
    for(const [destination,source,body,revision] of [[child,'Source child',graph,1],[parent,'Source parent',bundleGraph,2],['Custom draft','Customized',graph,2]] as const){
      await owner.query('INSERT INTO kernel.drafts(tenant,definition,revision,graph) VALUES ($1,$2,$3,$4)',[tenant,destination,revision,body]);
      await owner.query(`INSERT INTO kernel.events(tenant,definition,revision,event,actor,authority,cause) VALUES($1,$2,1,'workflow.imported','designer','designer',$3)`,
        [tenant,destination,JSON.stringify({name:source,version:4,provenance:{issuer,keyId:'previous'}})]);
    }
    await owner.query('UPDATE kernel.service_directory SET child_only=true WHERE tenant=$1 AND definition=$2',[tenant,child]);
    await owner.query('INSERT INTO kernel.versions(tenant,definition,version,graph) VALUES($1,$2,1,$3)',[tenant,parent,bundleGraph]);
    await apply('035-package-baselines.sql');
    await apply('036-withdrawal-followups.sql');
    await apply('037-mail-reports.sql');
    await apply('038-equipment-loans.sql');
    await apply('039-resolution-confirmation.sql');
    await apply('040-directory-dispatch.sql');
    await apply('041-equipment-returns.sql');
    await apply('042-privileged-read-audit.sql');
    await apply('043-duplicate-review.sql');
    await apply('044-approval-coverage.sql');
    await apply('045-approval-deadline.sql');
    await apply('046-manual-access-outcome.sql');
    await apply('047-question-followup.sql');
    await apply('048-false-alarm.sql');
    await apply('049-saved-views.sql');
    await apply('050-team-triage.sql');
    await apply('051-worker-discovery.sql');
    await apply('052-request-updates.sql');
    await apply('053-support-portals.sql');
    await apply('054-support-notices.sql');
    await apply('055-portal-content.sql');
    await apply('056-service-routing.sql');
    await apply('057-request-recovery.sql');
    await apply('058-service-targets.sql');
    await apply('059-file-controls.sql');
    await apply('060-no-response.sql');
    await apply('061-branch-recovery.sql');
    await apply('062-portal-drafts.sql');
    await apply('063-operations.sql');
    await apply('064-draft-expiry.sql');
    await apply('065-attachment-disposal.sql');
    await apply('066-closure-outcomes.sql');
    await apply('067-service-pauses.sql');
    await apply('068-skills.sql');
    await apply('069-retention.sql');
    await apply('070-staffing.sql');
    await apply('071-communications.sql');
    await apply('072-managed-backups.sql');
    await apply('073-regional-calendars.sql');
    await apply('074-shift-rotation.sql');
    await apply('075-backup-schedule.sql');
    await apply('076-manager-voting.sql');
    await apply('077-approval-groups.sql');
    await apply('078-planning-controls.sql');
    await apply('079-shared-workload.sql');
    await apply('080-loan-terms.sql');
    await apply('081-service-advisories.sql');
    await apply('082-request-experience.sql');
    await apply('083-draft-activity.sql');
    await apply('084-private-draft-counts.sql');
    await apply('085-admin-pages.sql');
    await apply('086-portal-topics.sql');
    await apply('087-own-addresses.sql');
    await apply('088-version-numbers.sql');
    await apply('089-address-mail.sql');
    await apply('090-support-uploads.sql');
    await apply('091-staff-conversation.sql');
    await apply('092-email-change.sql');
    await apply('093-email-domains.sql');
    await apply('094-agents.sql');
    await apply('095-file-size.sql');
    await apply('096-agent-files.sql');
    await apply('097-email-invites.sql');await apply('098-people.sql');
    await apply('099-requests-for-others.sql');await apply('100-invite-limits.sql');
    await apply('101-operator.sql');
    await apply('102-first-invites.sql');
    const baselines=(await owner.query('SELECT definition,root,graph FROM kernel.package_baselines WHERE tenant=$1',[tenant])).rows;
    assert.equal(baselines.find(row=>row.definition===child)?.root,parent);
    assert.deepEqual(baselines.find(row=>row.definition===parent)?.graph,JSON.parse(bundleGraph));
    assert.equal(baselines.find(row=>row.definition==='Custom draft')?.graph,null);
    const kernel = new Kernel(app);
    assert.deepEqual((await kernel.requests(as('requester'))).services.find(s=>s.definition==='handoff')?.questions,[]);
    assert.deepEqual((await kernel.assigned(as('technician')))[0].answers,[]);
    await kernel.addHandoffNote(as('technician'),'provider',run,'verify',1,randomUUID(),'Continuing the existing task.');
    assert.equal((await kernel.handoff(as('technician'),'provider',run))[0].body,'Continuing the existing task.');
    assert.equal(await kernel.start(as('requester'),'handoff',1,'legacy'),run);
    assert.equal(await kernel.complete(as('technician'),run,'verify'),true);
    assert.equal(await kernel.advance(as('local-worker')),true);
    const trace = await kernel.inspect(as('designer'),run);
    assert.equal(trace.version,1);
    assert.equal(trace.outcome,'Receipt verified');
  } finally {
    await Promise.all([owner.end(),app.end()]);
    try { if (created) await admin.query('DROP DATABASE '+name); } finally { await admin.end(); }
  }
});

test('every versioned migration is registered for install and upgrade',async()=>{
  const files=(await readdir(new URL('../db/',import.meta.url))).filter(n=>/^\d{3}-.*\.sql$/.test(n)).sort();
  const script=await readFile(new URL('../scripts/kernel-migrations.ts',import.meta.url),'utf8');
  assert.deepEqual(['001-kernel.sql',...(script.match(/\d{3}-[a-z0-9-]+\.sql/g)??[])],files);
  const upgrade=await readFile(new URL(import.meta.url),'utf8');
  assert.deepEqual(upgrade.split("test('every versioned")[0].match(/\d{3}-[a-z0-9-]+\.sql/g),files);
});
