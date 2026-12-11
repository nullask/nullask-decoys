import type { Mirror } from "nullask-mirror";

export interface Request { sell: string; buy: string; amount: string }

/**
 * Hides a request in a group with n decoys. list[at] is the real request.
 * Without a mirror, each decoy sells the same token.
 */
export declare function decoys(real: Request, n: number, mirror?: Mirror | null): { list: Request[]; at: number };
/** The request as one sentence: "Quote 40,000 USDC to ETH." */
export declare function line(request: Request): string;
