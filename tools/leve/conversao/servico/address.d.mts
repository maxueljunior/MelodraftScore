// Types for address.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
export const CLOUDFLARE_V4: string[];
export const CLOUDFLARE_V6: string[];
export function plain(address: string | undefined): string;
export function isCloudflare(address: string): boolean;
export function clientAddress(socketAddress: string | undefined, headers: Record<string, string | string[] | undefined>, tunnel?: boolean): { address: string; viaCloudflare: boolean; local: boolean };
export function addressPrefix(address: string): string;
export function addressKeyer(secret?: Buffer): (address: string) => string;
export function deviceKeyer(secret?: Buffer): (id: string | undefined) => string | null;
