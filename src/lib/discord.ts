import { requireEnv } from "@/lib/env";
import { allowedHobbyRoleIds } from "@/lib/hobby-roles";
import { ROLE_CATALOG } from "@/lib/roles";

/** 音楽ゲーム学園 Discord サーバー。秘密情報ではないため定数として持つ */
export const ACADEMY_GUILD_ID = "1518532514489307218";

const API_BASE = "https://discord.com/api/v10";
const GUILDS_ENDPOINT = `${API_BASE}/users/@me/guilds?limit=200`;
const MEMBER_ENDPOINT = `${API_BASE}/users/@me/guilds/${ACADEMY_GUILD_ID}/member`;
const GUILD_ROLES_ENDPOINT = `${API_BASE}/guilds/${ACADEMY_GUILD_ID}/roles`;
const BOT_MEMBERS_ENDPOINT = `${API_BASE}/guilds/${ACADEMY_GUILD_ID}/members`;
const MAJOR_ROLE_IDS = new Set(
  Object.entries(ROLE_CATALOG)
    .filter(([, role]) => role.kind === "major")
    .map(([roleId]) => roleId),
);

export type DiscordApiErrorKind =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "server"
  | "invalid_response"
  | "unknown";

export class DiscordApiError extends Error {
  readonly kind: DiscordApiErrorKind;
  readonly status: number;

  constructor(kind: DiscordApiErrorKind, status: number) {
    super("Discord APIから情報を取得できませんでした。");
    this.name = "DiscordApiError";
    this.kind = kind;
    this.status = status;
  }
}

export interface DiscordGuildSummary {
  id: string;
}

export interface DiscordGuildMember {
  roles: string[];
}

export interface DiscordRolePositions {
  [roleId: string]: number;
}

export interface DiscordGuildRole {
  id: string;
  name: string;
  position: number;
}

function errorKind(status: number): DiscordApiErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server";
  return "unknown";
}

async function getJson<T>(endpoint: string, accessToken: string): Promise<T> {
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) throw new DiscordApiError(errorKind(response.status), response.status);
  try {
    return (await response.json()) as T;
  } catch {
    throw new DiscordApiError("invalid_response", response.status);
  }
}

/** アクセストークンの持ち主が学園のDiscordサーバーに所属しているか確認する。 */
export async function isAcademyMember(accessToken: string): Promise<boolean> {
  const guilds = await getJson<DiscordGuildSummary[]>(GUILDS_ENDPOINT, accessToken);
  return Array.isArray(guilds) && guilds.some((guild) => guild?.id === ACADEMY_GUILD_ID);
}

/** 本人のGuild Member情報を取得する。404はギルド未参加として扱う。 */
export async function getAcademyMember(accessToken: string): Promise<DiscordGuildMember | null> {
  const response = await fetch(MEMBER_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new DiscordApiError(errorKind(response.status), response.status);

  try {
    const body = (await response.json()) as { roles?: unknown };
    if (!Array.isArray(body.roles) || !body.roles.every((role): role is string => typeof role === "string")) {
      throw new DiscordApiError("invalid_response", response.status);
    }
    return { roles: body.roles };
  } catch (error) {
    if (error instanceof DiscordApiError) throw error;
    throw new DiscordApiError("invalid_response", response.status);
  }
}

/** ロール取得の境界。ID以外のDiscordプロフィール情報はここから返さない。 */
export async function getAcademyRoleIds(accessToken: string): Promise<string[]> {
  const member = await getAcademyMember(accessToken);
  return member?.roles ?? [];
}

async function getAcademyMemberRolesWithBot(discordUserId: string, botToken: string): Promise<string[]> {
  if (!/^\d{17,20}$/.test(discordUserId)) {
    throw new Error("DiscordユーザーIDが不正です。");
  }
  const endpoint = `${BOT_MEMBERS_ENDPOINT}/${encodeURIComponent(discordUserId)}`;
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bot ${botToken}` },
    cache: "no-store",
  });
  if (!response.ok) throw new DiscordApiError(errorKind(response.status), response.status);

  try {
    const body = (await response.json()) as { roles?: unknown };
    if (!Array.isArray(body.roles) || !body.roles.every((role): role is string => typeof role === "string")) {
      throw new DiscordApiError("invalid_response", response.status);
    }
    return body.roles;
  } catch (error) {
    if (error instanceof DiscordApiError) throw error;
    throw new DiscordApiError("invalid_response", response.status);
  }
}

async function setAcademyMemberRoleWithBot(
  discordUserId: string,
  roleId: string,
  enabled: boolean,
  botToken: string,
): Promise<void> {
  const endpoint = `${BOT_MEMBERS_ENDPOINT}/${encodeURIComponent(discordUserId)}/roles/${encodeURIComponent(roleId)}`;
  const response = await fetch(endpoint, {
    method: enabled ? "PUT" : "DELETE",
    headers: { Authorization: `Bot ${botToken}` },
    cache: "no-store",
  });
  if (!response.ok) throw new DiscordApiError(errorKind(response.status), response.status);
}

export async function getAcademyRoleIdsWithBot(discordUserId: string): Promise<string[]> {
  return getAcademyMemberRolesWithBot(discordUserId, requireEnv("DISCORD_BOT_TOKEN"));
}

export async function getAcademyGuildRolesWithBot(): Promise<DiscordGuildRole[]> {
  const response = await fetch(GUILD_ROLES_ENDPOINT, {
    headers: { Authorization: `Bot ${requireEnv("DISCORD_BOT_TOKEN")}` },
    cache: "no-store",
  });
  if (!response.ok) throw new DiscordApiError(errorKind(response.status), response.status);

  try {
    const roles = (await response.json()) as unknown;
    if (
      !Array.isArray(roles)
      || !roles.every((role) =>
        typeof role === "object"
        && role !== null
        && "id" in role
        && typeof role.id === "string"
        && "name" in role
        && typeof role.name === "string"
        && "position" in role
        && typeof role.position === "number")
    ) {
      throw new DiscordApiError("invalid_response", response.status);
    }
    return roles.map((role) => ({ id: role.id, name: role.name, position: role.position }));
  } catch (error) {
    if (error instanceof DiscordApiError) throw error;
    throw new DiscordApiError("invalid_response", response.status);
  }
}

export async function getAcademyRolePositionsWithBot(): Promise<DiscordRolePositions> {
  const roles = await getAcademyGuildRolesWithBot();
  return Object.fromEntries(roles.map((role) => [role.id, role.position]));
}

/**
 * 対象カテゴリのロールだけを個別APIで追加・削除する。
 * 他のロールを取得時点の一覧で上書きしない。
 */
async function updateAcademyMemberRoles(
  discordUserId: string,
  desiredRoleIds: string[],
  allowedRoleIds: ReadonlySet<string>,
  roleKindLabel: string,
): Promise<void> {
  const botToken = requireEnv("DISCORD_BOT_TOKEN");
  const currentRoles = await getAcademyMemberRolesWithBot(discordUserId, botToken);
  if (!desiredRoleIds.every((roleId) => allowedRoleIds.has(roleId))) {
    throw new Error(`変更対象に${roleKindLabel}ロール以外が含まれています。`);
  }
  const currentTargets = new Set(currentRoles.filter((roleId) => allowedRoleIds.has(roleId)));
  const desiredTargets = new Set(desiredRoleIds);
  const rolesToRemove = [...currentTargets].filter((roleId) => !desiredTargets.has(roleId));
  const rolesToAdd = [...desiredTargets].filter((roleId) => !currentTargets.has(roleId));

  for (const roleId of rolesToRemove) {
    await setAcademyMemberRoleWithBot(discordUserId, roleId, false, botToken);
  }
  for (const roleId of rolesToAdd) {
    await setAcademyMemberRoleWithBot(discordUserId, roleId, true, botToken);
  }
}

/** 専攻ロール単位で追加・削除し、他のロールを上書きしない。 */
export async function updateAcademyMajorRoles(discordUserId: string, majorRoleIds: string[]): Promise<void> {
  await updateAcademyMemberRoles(discordUserId, majorRoleIds, MAJOR_ROLE_IDS, "専攻");
}

/** 趣味ロール単位で追加・削除し、他のロールを上書きしない。 */
export async function updateAcademyHobbyRoles(discordUserId: string, hobbyRoleIds: string[]): Promise<void> {
  await updateAcademyMemberRoles(discordUserId, hobbyRoleIds, allowedHobbyRoleIds(), "趣味");
}
