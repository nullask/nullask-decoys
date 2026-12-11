import type { Mirror } from "nullask-mirror";

export interface Request { sell: string; buy: string; amount: string }

/**
 * Hides a request in a group with n decoys. list[at] is the real request.
 * Without a mirror, each decoy sells the same token.
 * recent is a list of swaps that other people made. With it, 4 of 5 decoys copy the pair of one of them.
 */
export declare function decoys(real: Request, n: number, mirror?: Mirror | null, recent?: readonly Pick<Request, "sell" | "buy">[]): { list: Request[]; at: number };
/** The pairs of the Uniswap V2 swaps of the last blocks. It asks for all the pools, so it does not show your pair. */
export declare function readRecent(rpc?: string, blocks?: number): Promise<{ sell: string; buy: string }[]>;
/** The request as one sentence: "Quote 40,000 USDC to ETH." */
export declare function line(request: Request): string;
