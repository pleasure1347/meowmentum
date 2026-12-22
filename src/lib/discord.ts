/**
 * The Discord application behind the focus room (SPEC §14, phase 13). Public:
 * an application id is not a secret (the client secret never leaves Cloudflare).
 * Null until the application exists; the "Add to Discord" link stays hidden.
 */
export const DISCORD_APP_ID: string | null = null;

/** Where someone adds the focus room to Discord. */
export const discordAddUrl = (appId: string) => `https://discord.com/oauth2/authorize?client_id=${appId}`;
