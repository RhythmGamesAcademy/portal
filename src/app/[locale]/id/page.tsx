import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { StudentIdView } from "@/components/student-id-view";
import { SignOutButton } from "@/components/sign-out-button";
import type { HobbyRoleOption } from "@/components/hobby-role-editor";
import { getDictionary } from "@/i18n";
import { isLocale, localizedPath, type Locale } from "@/i18n/config";
import { DiscordApiError, getAcademyGuildRolesWithBot, getAcademyRoleIdsWithBot } from "@/lib/discord";
import { optionalEnv } from "@/lib/env";
import { allowedHobbyRoleIds, configuredHobbyRoleIds } from "@/lib/hobby-roles";
import { ROLE_CATALOG, roleLabel, rolesFromDiscordIds, unavailableRoleSnapshot } from "@/lib/roles";
import { findStudentByHash } from "@/services/students";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: value } = await params;
  if (!isLocale(value)) return {};
  return { title: getDictionary(value).metadata.idTitle };
}

export default async function StudentIdPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: value } = await params;
  if (!isLocale(value)) notFound();
  const locale: Locale = value;
  const dictionary = getDictionary(locale);
  const session = await auth();
  if (!session?.discordHash) redirect(localizedPath(locale));
  const student = await findStudentByHash(session.discordHash);
  let roles = session.roles ?? unavailableRoleSnapshot();
  let hobbyOptions: HobbyRoleOption[] = [];
  const canEditRoles = Boolean(session.discordUserId && optionalEnv("DISCORD_BOT_TOKEN"));
  if (canEditRoles) {
    try {
      const [roleIds, guildRoles] = await Promise.all([
        getAcademyRoleIdsWithBot(session.discordUserId),
        getAcademyGuildRolesWithBot(),
      ]);
      const rolePositions = Object.fromEntries(guildRoles.map((role) => [role.id, role.position]));
      roles = rolesFromDiscordIds(roleIds, rolePositions, allowedHobbyRoleIds());
      const guildRoleById = new Map(guildRoles.map((role) => [role.id, role]));
      const staticHobbyOptions: HobbyRoleOption[] = Object.entries(ROLE_CATALOG)
        .filter(([, role]) => role.kind === "hobby")
        .flatMap(([, role]) => {
          const label = roleLabel(role.code, locale);
          return label ? [{ code: role.code, label, searchTerms: [role.nameJa, role.nameEn] }] : [];
        });
      const configuredHobbyOptions: HobbyRoleOption[] = configuredHobbyRoleIds().flatMap((roleId) => {
        if (ROLE_CATALOG[roleId]) return [];
        const role = guildRoleById.get(roleId);
        return role ? [{ code: roleId, label: role.name, searchTerms: [role.name] }] : [];
      });
      hobbyOptions = [...staticHobbyOptions, ...configuredHobbyOptions];
    } catch (error) {
      if (!(error instanceof DiscordApiError)) throw error;
      console.error("Failed to load Discord roles for the student ID page.", error);
      roles = unavailableRoleSnapshot();
    }
  }

  return (
    <StudentIdView
      student={student}
      locale={locale}
      dictionary={dictionary}
      roles={roles}
      canEditRoles={canEditRoles && roles.rolesAvailable}
      hobbyOptions={hobbyOptions}
      signOut={<SignOutButton redirectTo={localizedPath(locale)} label={dictionary.id.signOut} pendingLabel={dictionary.id.signOutPending} />}
    />
  );
}
