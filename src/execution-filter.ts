export const historyFilters={
  failed:'Failed fulfillment',no_reply:'Closed without reply',false_alarm:'False alarms',
  all:'All executions',open:'Open requests',processing:'In progress',week:'Completed this week',
  'period-7':'Resolved in the last 7 days','period-14':'Resolved in the last 14 days','period-30':'Resolved in the last 30 days',
  'period-90':'Resolved in the last 90 days'
} as const;
export type ExecutionFilter=keyof typeof historyFilters;
export function executionFilter(value:string):value is ExecutionFilter{return Object.hasOwn(historyFilters,value);}
