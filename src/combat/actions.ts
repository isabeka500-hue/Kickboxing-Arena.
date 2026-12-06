import { MOVES } from './moves';

/** Every button on screen = exactly one technique. Left/right are the fighter's real left/right hand or leg,
 *  so they stay correct for orthodox and southpaw stances. */
export interface Action {
  id: string; name: string; short: string; group: 'hands' | 'legs'; key: string; pad: string; orth: string; south: string; anim: string;
}
const A = (id: string, name: string, short: string, group: 'hands' | 'legs', key: string, pad: string, orth: string, south: string, anim: string): Action => ({ id, name, short, group, key, pad, orth, south, anim });
export const ACTIONS: Action[] = [
  A('L_straight', 'Левый прямой', 'Л.ПРЯМ', 'hands', 'J', 'X', 'jab', 'cross', 'Левое плечо идёт вперёд, рука выстреливает по прямой от подбородка и сразу возвращается в защиту.'),
  A('R_straight', 'Правый прямой', 'П.ПРЯМ', 'hands', 'K', 'Y', 'cross', 'jab', 'Таз и корпус разворачиваются, вес уходит на переднюю ногу, правая рука бьёт прямо; левая прикрывает лицо.'),
  A('L_hook', 'Левый боковой', 'Л.БОК', 'hands', 'U', 'A', 'lHook', 'rHook', 'Короткий разворот корпуса, левый локоть поднимается и рука идёт по дуге сбоку в голову.'),
  A('R_hook', 'Правый боковой', 'П.БОК', 'hands', 'I', 'B', 'rHook', 'lHook', 'Сильное вращение таза и плеч, правая рука по широкой дуге; вес переносится на левую ногу.'),
  A('uppercut', 'Апперкот', 'АППЕР', 'hands', 'O', '← (D-pad)', 'rUpper', 'rUpper', 'Боец приседает, толкается ногами и бьёт задней рукой снизу вверх в подбородок.'),
  A('body', 'Удар в корпус', 'КОРПУС', 'hands', 'H', '→ (D-pad)', 'body', 'body', 'Боец пригибается и бьёт передней рукой в корпус, голова уходит с линии атаки.'),
  A('L_mid', 'Middle Kick левой', 'Л.MID', 'legs', 'Z', 'LB+X', 'midKickLead', 'midKick', 'Опорная нога разворачивается, таз проворачивается, левое колено поднимается, голень бьёт в корпус.'),
  A('R_mid', 'Middle Kick правой', 'П.MID', 'legs', 'X', 'LB+Y', 'midKick', 'midKickLead', 'Опорная нога на носок, таз проворачивается, правая голень по дуге в корпус, корпус откидывается.'),
  A('L_low', 'Low Kick левой', 'Л.LOW', 'legs', 'C', 'LB+A', 'lowKickLead', 'lowKick', 'Боец проворачивает таз и бьёт левой голенью по бедру противника.'),
  A('R_low', 'Low Kick правой', 'П.LOW', 'legs', 'V', 'LB+B', 'lowKick', 'lowKickLead', 'Сильный разворот таза, правая голень рубит по бедру, руки остаются у головы.'),
  A('high', 'High Kick', 'HIGH', 'legs', 'B', '↑ (D-pad)', 'highKick', 'highKick', 'Опорная нога на носок, корпус откидывается, нога по дуге уходит в голову.'),
  A('knee', 'Удар коленом', 'КОЛЕНО', 'legs', 'N', '↓ (D-pad)', 'knee', 'knee', 'Руки тянут голову вперёд, колено задней ноги бьёт вверх в корпус.'),
  A('counter', 'Контрудар', 'КОНТР', 'hands', 'E', 'RS', 'counter', 'counter', 'Быстрый прямой после защиты: максимально сильный сразу после блока или уклонения.'),
];
export const ACTION_BY_ID: Record<string, Action> = Object.fromEntries(ACTIONS.map(a => [a.id, a]));

/** Technique id (a button alias or a raw move id) -> move id for the fighter's stance. */
export function resolveStrike(strike: string, stance: 1 | -1): string {
  const a = ACTION_BY_ID[strike];
  return a ? (stance === 1 ? a.orth : a.south) : strike;
}
/** Inverse (used by the AI so its combos use the same button aliases as the player). */
export function aliasOf(moveId: string, stance: 1 | -1): string {
  for (const a of ACTIONS) if (resolveStrike(a.id, stance) === moveId) return a.id;
  return moveId;
}
/** Stable list for the online wire format. */
export const STRIKE_LIST: string[] = ['', ...ACTIONS.map(a => a.id), ...Object.keys(MOVES)];
export const strikeLabel = (id: string) => ACTION_BY_ID[id]?.name ?? MOVES[id]?.name ?? id;
