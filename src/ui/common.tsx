import { Alert, Badge, Collapse, CollapseContent, CollapseTitle, EmptyState } from '@wizeworks/silicaui-react';
import { useCallback, useEffect, useRef, useState } from 'react';
export type Role = 'initiator' | 'provider' | 'manager' | 'designer';
export const labels: Record<Role, string> = {
  initiator: 'Requests',
  provider: 'My work',
  manager: 'Operations',
  designer: 'Workflow studio',
};
export const roleNames: Record<Role, string> = {
  initiator: 'Requester',
  provider: 'Provider',
  manager: 'Manager',
  designer: 'Administrator',
};
export type Workspace = { tenant: string; title: string; roles: Role[] };
export type Person = { actor: string; name: string; roles: Role[] };
import {closureLabel,type Closure} from '../closure.ts';
export type Run = {
  group_name?:string;voting?:import('../definition.ts').Voting;cast_count?:number;yes_count?:number;
  required_skills?:string[];
  closure_kind?:Closure|null;
  priority?:number;priority_revision?:number;updated_at?:string;context_record?:string|null;
  auto_decline?:boolean;
  coverage_id?:string|null;
  timer_revision?:string;workflow_node?:string;
  directory_waiting?:boolean;verifying_access?:boolean;waiting_children?:boolean;parent?:string;wake_at?:string;waiting_signal?:string;blocked_reason?:string;subject?:string;unassigned?:boolean;
  opened_at?:string|null;
  missing_manager?:boolean;queued_team?:boolean;team?:string|null;
  finished_steps?:number; total_steps?:number;
  deadline_paused?:boolean;due_at?:string; escalated_at?:string;
  answers?: import('../intake.ts').Answer[];
  run: string;
  definition: string;
  state: string;
  outcome: string | null;
  queued_at: string;
  kind?: string;
  delivery?: string;
  node?: string;
  instructions?: string;
  assignee?: string;
  needs_reply?: boolean;
  triage?:boolean;
  assignee_id?: string;
  assignment_revision?: number;
  mine?: boolean;
  version?: number;
};
export type Task = {
  effort?:{minutes:number;revision:number}|null;
  request_type?:string;
  manual_access?:boolean;
  alert_review?:string|null;
  confirmation_required?:boolean;
  return_pending?:boolean;
  path?:import('../request-path.ts').PathStep[];team_name?:string|null;requester_id?:string|null;
  reconciliation?:{run:string;node:string;kind:string;workflow:string;receipt?:string;delivery?:string;group?:string;member?:string}|null;
  priority:number;
  subject?:string;
  team?:string|null;
  opened_at:string|null; assignment_revision:number;
  requester:string|null;version:number;
  deadline_paused?:boolean;due_at?:string; escalated_at?:string;
  clarifications: import('./clarifications.tsx').Clarification[];
  answers?: (import('../intake.ts').Answer & {kind?:'asset'|'place'|'custom'})[];
  run: string;
  definition: string;
  node: string;
  instructions: string;
  queued_at: string;
};
export class ApiError extends Error {
  readonly status: number;
  constructor(status:number, message:string) { super(message); this.status=status; }
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  let response = await fetch(
    path,
    body === undefined
      ? {}
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  );
  // A burst of page opens can exhaust the session lookup window. Never replay a mutation.
  if(response.status===429&&body===undefined&&path==='/api/auth/get-session'){
    const header=response.headers.get('Retry-After')??response.headers.get('X-Retry-After')??'2';
    const wait=/^\d+$/.test(header)?Number(header)*1000:Date.parse(header)-Date.now();
    if(Number.isFinite(wait)&&wait<=30000){
      await new Promise(resolve=>setTimeout(resolve,Math.max(1000,wait)+250));
      response=await fetch(path);
    }
  }
  if (response.status === 401) {
    location.assign('/login');
    throw Error('Sign in to continue');
  }
  if(response.status===403)window.dispatchEvent(new Event('workspace-access-review'));
  const data = await response.json();
  if (!response.ok) throw new ApiError(response.status,data.error || data.message || 'Request failed. Please try again.');
  return data;
}
export function useResource<T>(path: string|null, poll:boolean|number = false, retainWithin?:string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const generation = useRef(0);
  const previousScope=useRef<string|undefined>(undefined);
  const [loadedPath,setLoadedPath]=useState<string|null>();
  const reload = useCallback(async () => {
    if(path===null)return;
    const id = ++generation.current;
    try {
      const value = await api<T>(path);
      if (generation.current === id) {
        setData(value);
        setLoadedPath(path);
        setError('');
      }
    } catch (e) {
      if (generation.current === id) {
        if(retainWithin!==undefined||e instanceof ApiError && (e.status===403||e.status===404))setData(undefined);
        setError((e as Error).message);
      }
    }
  }, [path,retainWithin]);
  useEffect(() => {
    // Keep matching rows mounted across filter changes so their open editors survive.
    if(!retainWithin||previousScope.current!==retainWithin||path===null)setData(undefined);
    previousScope.current=retainWithin;
    setError('');
    if(path===null)return;
    void reload();
    const interval = poll
      ? setInterval(() => {
          if (!document.hidden) void reload();
        }, typeof poll==='number'?poll:2000)
      : undefined;
    return () => {
      generation.current++;
      clearInterval(interval);
    };
  }, [reload,poll,path,retainWithin]);
  return {data,error,reload,updating:!error&&loadedPath!==path};
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('');
  const lock = useRef(false);
  async function act(fn: () => Promise<string | void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setMessage((await fn()) || '');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, act, error, message, notice: <Feedback error={error} message={message} /> };
}
export function Feedback({ error, message }: { error?: string; message?: string }) {
  return (
    <>
      {error && <Alert color="error" variant="soft" role="alert">{error}</Alert>}
      {message && <Alert color="success" variant="soft" role="status">{message}</Alert>}
    </>
  );
}
export function Status({ run }: { run: Run }) {
  const label =
    run.state === 'waiting'
      ? run.blocked_reason?'Needs attention':run.verifying_access?'Verifying access':run.needs_reply?'Awaiting requester':run.waiting_children?'Waiting on related work':run.wake_at?'Scheduled to resume':run.waiting_signal?'Waiting for confirmation':run.kind==='humanTask' && run.unassigned && !run.queued_team?'Awaiting assignment':run.missing_manager?'Manager needed':run.queued_team?'In team queue':run.delivery ? (run.delivery==='blocked'?'Needs attention':'Awaiting receipt') : run.kind === 'approval'
        ? 'Awaiting approval'
        : 'Awaiting provider'
      : ({ ready: 'In progress', completed: 'Completed', rejected: 'Declined', cancelled: closureLabel(run.closure_kind) }[run.state] ?? run.state);
  const color = run.state === 'waiting' ? 'warning' : run.state === 'completed' ? 'success' : run.state === 'rejected'||run.closure_kind==='failed' ? 'error' : 'neutral';
  return <Badge color={color} variant="soft">{label}</Badge>;
}
export function time(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <EmptyState size="sm">{children}</EmptyState>;
}

export function RequestReference({run}:{run:string}) {
  return <Collapse ghost className="request-reference"><CollapseTitle>Number {run.slice(0,8)}</CollapseTitle><CollapseContent><code>{run}</code></CollapseContent></Collapse>;
}
