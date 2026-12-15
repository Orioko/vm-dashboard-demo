export type ToWorker =
  | { type: 'request'; id: number; method: string; path: string; body?: unknown }
  | { type: 'connect'; socketId: number }
  | { type: 'send'; socketId: number; data: string }
  | { type: 'disconnect'; socketId: number };

export type FromWorker =
  | { type: 'response'; id: number; status: number; body: unknown }
  | { type: 'opened'; socketId: number }
  | { type: 'message'; socketId: number; data: string }
  | { type: 'closed'; socketId: number };
