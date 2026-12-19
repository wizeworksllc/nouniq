export const accessOutcomes={
  license:'No license is available. Contact the service owner to discuss alternatives.',
  budget:'Funding is unavailable for this request. Contact your manager to review the budget.',
  eligibility:'This account is ineligible for the requested access. Contact the service owner for details.',
  unavailable:'The requested service is unavailable. Contact support for alternatives.'
};
export type AccessFailure=keyof typeof accessOutcomes;
