export const m9PilotProgram='nalanda-m9-pilot-v1';
export const eventDuration=row=>row.program===m9PilotProgram?1800000:3600000;
export const eventGuestLimit=row=>row.program===m9PilotProgram?row.guestLimit:3;
