export type Part = 'head' | 'body' | 'legs';
export type MoveType = 'punch' | 'kick';
export type ActionState =
  | 'idle' | 'move' | 'attack' | 'block' | 'dodge' | 'dash' | 'hit' | 'stagger'
  | 'down' | 'getup' | 'ko' | 'win' | 'lose' | 'clinch' | 'clinched';
export type Tactic = 'balanced' | 'aggressive' | 'defensive' | 'counter';
export type JudgeStyle = 'balanced' | 'aggressive' | 'defensive';

export interface Stats { power: number; speed: number; defense: number; stamina: number; accuracy: number }
export interface Traits {
  headDef?: number; legDef?: number; kickMul?: number; punchMul?: number; regen?: number; counterMul?: number;
}

/** One simulation tick of controller input. fwd: +1 toward opponent. side: +1 = stick up. Edge flags are true only on the press tick. */
export interface InputFrame {
  fwd: number; side: number;
  punch: boolean; kick: boolean; block: boolean; dodge: boolean;
  special: boolean; clinch: boolean; dash: boolean; stance: boolean;
}
export const emptyInput = (): InputFrame => ({
  fwd: 0, side: 0, punch: false, kick: false, block: false, dodge: false,
  special: false, clinch: false, dash: false, stance: false,
});

export interface Rules {
  rounds: number; roundTime: number; breakTime: number;
  koEnabled: boolean; threeKnockdown: boolean; judge: JudgeStyle;
  practice?: boolean; // training: nobody can lose, resources refill
  startDist?: number;
}
export const DEFAULT_RULES: Rules = {
  rounds: 3, roundTime: 90, breakTime: 6, koEnabled: true, threeKnockdown: true, judge: 'balanced',
};

export interface FighterInit {
  name: string; stats: Stats; height: number; weight?: number;
  reachMul?: number; stance?: 1 | -1; hp?: number;
  hpFrac?: number; stamFrac?: number;
  unlocked?: string[] | null; combos?: string[] | null;
  traits?: Traits; tactic?: Tactic;
}

export interface SimEvent {
  type: string; who: number; target?: number; part?: Part; power?: number;
  moveId?: string; x: number; y: number; z: number; text?: string; n?: number;
}

export interface FightStat {
  thrown: number; landed: number; blocked: number; dodged: number; damage: number; taken: number;
  combos: number; maxCombo: number; crits: number; counters: number; perfectBlocks: number;
  perfectDodges: number; knockdowns: number; roundPts: number; roundLanded: number; whiffs: number;
  roundDef: number;
}
export const newStat = (): FightStat => ({
  thrown: 0, landed: 0, blocked: 0, dodged: 0, damage: 0, taken: 0, combos: 0, maxCombo: 0, crits: 0,
  counters: 0, perfectBlocks: 0, perfectDodges: 0, knockdowns: 0, roundPts: 0, roundLanded: 0, whiffs: 0, roundDef: 0,
});

export interface FightResult {
  winner: number; // 0, 1, or -1 for a draw
  method: 'KO' | 'TKO' | 'DEC' | 'DRAW' | 'QUIT';
  decision: '' | 'unanimous' | 'majority' | 'split' | 'draw';
  round: number; time: number; text: string;
  cards: [number, number][][]; // per judge, per round
  st: [FightStat, FightStat];
  hp: [number, number]; names: [string, string]; kd: [number, number];
}
