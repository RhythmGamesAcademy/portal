import { optionalEnv } from "@/lib/env";
import { ROLE_CATALOG } from "@/lib/roles";

const DISCORD_ROLE_ID_PATTERN = /^\d{17,20}$/;

/**
 * 環境変数 DISCORD_HOBBY_ROLE_IDS に列挙された、サイトから編集可能にする趣味ロールのID。
 * ロール名やIDをコードへ固定せず、Discordサーバー側の設定を正本として扱う。
 */
export function configuredHobbyRoleIds(): string[] {
  const raw = optionalEnv("DISCORD_HOBBY_ROLE_IDS");
  if (!raw) return [];

  return [...new Set(
    raw
      .split(",")
      .map((value) => value.trim())
      .filter((value) => DISCORD_ROLE_ID_PATTERN.test(value)),
  )];
}

/**
 * 趣味ロールとして追加・削除してよいDiscordロールIDの集合。
 * ROLE_CATALOG に別種別で登録済みのロールは、設定ミスで上書き対象にならないよう除外する。
 */
export function allowedHobbyRoleIds(): Set<string> {
  const allowed = new Set<string>();
  for (const [roleId, role] of Object.entries(ROLE_CATALOG)) {
    if (role.kind === "hobby") allowed.add(roleId);
  }
  for (const roleId of configuredHobbyRoleIds()) {
    if (!ROLE_CATALOG[roleId]) allowed.add(roleId);
  }
  return allowed;
}
