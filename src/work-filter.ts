export const workStates=['','stuck','nobody','approval','reply','escalated','system','done'] as const;
export const workOrders=['due','priority','oldest'] as const;
export type WorkState=typeof workStates[number];
export type WorkOrder=typeof workOrders[number];
