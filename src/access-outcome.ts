// What the person who asked reads when a worker could not give the access.
export const accessOutcomes={
  license:'There is no free license now. Ask the person who looks after this service what else is possible.',
  budget:'There is no money for this now. Ask your manager about the budget.',
  eligibility:'Your account may not have this access. Ask the person who looks after this service why.',
  unavailable:'The service does not work now. Ask for help if you need something else.'
};
export type AccessFailure=keyof typeof accessOutcomes;
