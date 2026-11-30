// Ортақ типтер (клиент пен сервер). Құпия деректер мұнда жоқ.

export type RegStatus = "waiting" | "open" | "closed";

/** Барлық құрылғыларға ашық күй — жеке деректерсіз. */
export interface PublicState {
  status: RegStatus;
  registered: number;
  total: number;
  remaining: number;
  /** Жарамды (жойылмаған) билет нөмірлері — аты-жөнсіз. */
  tickets: number[];
  /** Анимациясы аяқталған жеңімпаздар билеттері (аты-жөнсіз). */
  winners: number[];
  resetId: string;
  serverTime: number;
}

export interface AdminParticipant {
  ticket: number;
  name: string;
  createdAt: number;
  isWinner: boolean;
}

export interface AdminWinner {
  order: number;
  ticket: number;
  name: string;
  at: number;
}

export interface AdminState {
  status: RegStatus;
  registered: number;
  total: number;
  remaining: number;
  participants: AdminParticipant[];
  winners: AdminWinner[];
  resetId: string;
  serverTime: number;
}

export interface TicketInfo {
  ticket: number;
  name: string;
  resetId: string;
}

export type RegisterError =
  | "wrong"
  | "used"
  | "not_started"
  | "finished"
  | "name"
  | "answer_format"
  | "locked"
  | "full"
  | "network";
