import NextAuth from "next-auth";
import Discord from "next-auth/providers/discord";
import { DiscordApiError, getAcademyMember, getAcademyRoleIds, isAcademyMember } from "@/lib/discord";
import { allowedHobbyRoleIds } from "@/lib/hobby-roles";
import { unavailableRoleSnapshot, rolesFromDiscordIds, type PortalRoleSnapshot } from "@/lib/roles";
import { ensureStudent } from "@/services/students";

declare module "next-auth" {
  interface Session {
    /** HMAC-SHA256 ダイジェスト。学籍レコードの引き当てに使う */
    discordHash: string;
    /** 専攻ロールの更新先を特定するためのDiscord ID */
    discordUserId: string;
    studentId: string;
    roles: PortalRoleSnapshot;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    discordHash?: string;
    discordUserId?: string;
    studentId?: string;
    academyRoles?: string[];
    majors?: string[];
    majorCount?: number;
    hobbies?: string[];
    rolesAvailable?: boolean;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Discord({
      issuer: "https://discord.com",
      // メールアドレスは要求しない
      authorization: { params: { scope: "identify guilds guilds.members.read" } },
    }),
  ],
  session: { strategy: "jwt" },
  pages: {
    signIn: "/",
    error: "/error",
  },
  callbacks: {
    /**
     * 所属確認と学籍の発行を行う。
     * 未参加者を /join へ送るため、jwt ではなくここで判定する
     * （jwt コールバックの例外は Auth.js が一律のエラーコードに丸めてしまう）。
     */
    async signIn({ account, profile }) {
      if (account?.provider !== "discord" || !account.access_token) return false;

      if (!(await isAcademyMember(account.access_token))) return "/join";

      // Guild Member APIの失敗は表示用ロールの失敗として扱う。404だけは参加状態と矛盾するため入口へ戻す。
      try {
        if (!(await getAcademyMember(account.access_token))) return "/join";
      } catch (error) {
        if (error instanceof DiscordApiError && error.kind === "not_found") return "/join";
      }

      const discordId = account.providerAccountId ?? (profile?.id as string | undefined);
      if (!discordId) return false;

      await ensureStudent(discordId);

      return true;
    },

    /**
     * 初回サインイン時にだけ生の Discord ID に触れる。
     * signIn で発行済みのため、ここでの ensureStudent は既存レコードの読み出しに落ちる。
     * Discord ID はロール更新時の対象特定に必要なため暗号化JWTとセッションに含める。
     * プロフィール情報とOAuthトークンは保存しない。
     */
    async jwt({ token, account, profile }) {
      if (account) {
        const discordId = account.providerAccountId ?? (profile?.id as string | undefined);
        if (!discordId) throw new Error("Discord ID を取得できませんでした。");

        const student = await ensureStudent(discordId);

        token.discordHash = student.discordHash;
        token.discordUserId = discordId;
        token.studentId = student.studentId;
        token.sub = student.discordHash;
        try {
          const roleSnapshot = account.access_token
            ? rolesFromDiscordIds(await getAcademyRoleIds(account.access_token), undefined, allowedHobbyRoleIds())
            : unavailableRoleSnapshot();
          token.academyRoles = roleSnapshot.academyRoles;
          token.majors = roleSnapshot.majors;
          token.majorCount = roleSnapshot.majorCount;
          token.hobbies = roleSnapshot.hobbies;
          token.rolesAvailable = roleSnapshot.rolesAvailable;
        } catch {
          const roleSnapshot = unavailableRoleSnapshot();
          token.academyRoles = roleSnapshot.academyRoles;
          token.majors = roleSnapshot.majors;
          token.majorCount = roleSnapshot.majorCount;
          token.hobbies = roleSnapshot.hobbies;
          token.rolesAvailable = roleSnapshot.rolesAvailable;
        }
        delete token.name;
        delete token.email;
        delete token.picture;
        const tokenRecord = token as Record<string, unknown>;
        delete tokenRecord.access_token;
        delete tokenRecord.refresh_token;
        delete tokenRecord.id_token;
      }
      return token;
    },

    async session({ session, token }) {
      session.discordHash = token.discordHash ?? "";
      session.discordUserId = token.discordUserId ?? "";
      session.studentId = token.studentId ?? "";
      session.roles = {
        academyRoles: token.academyRoles ?? [],
        majors: token.majors ?? [],
        majorCount: token.majorCount ?? 0,
        hobbies: token.hobbies ?? [],
        rolesAvailable: token.rolesAvailable ?? false,
      };
      return session;
    },
  },
});
