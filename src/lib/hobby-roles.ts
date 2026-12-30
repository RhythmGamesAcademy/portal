import { ROLE_CATALOG } from "@/lib/roles";

/**
 * 趣味ロールとして追加・削除してよいDiscordロールIDの集合。
 * ROLE_CATALOG に kind: "hobby" で登録されたロールだけを対象にする。
 */
export function allowedHobbyRoleIds(): Set<string> {
  const allowed = new Set<string>();
  for (const [roleId, role] of Object.entries(ROLE_CATALOG)) {
    if (role.kind === "hobby") allowed.add(roleId);
  }
  return allowed;
}
