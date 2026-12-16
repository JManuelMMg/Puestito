import { NextAuthOptions, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { primaryRole } from "@/lib/authz";
import { checkLoginAttempts, recordFailedAttempt, recordSuccessfulAttempt } from "@/lib/rate-limit";
import { secondFactor } from "@/lib/second-factor";
import { encodeFactor } from "@/lib/factor-message";
import { loginBlockedFor, loginFailed, loginSucceeded, passwordMatches } from "@/lib/login-guard";

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 días
  },
  cookies: {
    sessionToken: {
      name: `${process.env.NODE_ENV === "production" ? "__Secure-" : ""}next-auth.session-token`,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 30 * 24 * 60 * 60,
      },
    },
  },

  providers: [
    // Usuarios Puestito (compradores y staff) — Neon/PostgreSQL.
    CredentialsProvider({
      id: "puestito",
      name: "Puestito",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
        // Segundo paso (administradores y vendedores): código por SMS.
        code: { label: "Código", type: "text" },
        challengeId: { label: "Reto", type: "text" },
        phone: { label: "Celular", type: "tel" },
      },
      authorize: async (credentials, req): Promise<User | null> => {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email y contraseña son requeridos.");
        }
        if (credentials.email.length > 255 || credentials.password.length > 200) {
          throw new Error("Credenciales inválidas.");
        }

        const identifier = credentials.email.toLowerCase().trim();
        const headers = (req?.headers ?? {}) as Record<string, string | undefined>;
        const ip = headers["x-real-ip"]?.trim() || headers["x-forwarded-for"]?.split(",")[0]?.trim() || "unknown";

        // Bloqueo por cuenta y por IP (compartido entre instancias)
        const blockedFor = await loginBlockedFor(identifier, ip);
        if (blockedFor) {
          throw new Error(`Demasiados intentos. Intenta de nuevo en ${Math.ceil(blockedFor / 60)} minutos.`);
        }

        // Una sola consulta igual exista o no el correo; roles y puestos se cargan solo
        // DESPUÉS de validar la contraseña. Así el tiempo de respuesta no revela qué correos existen.
        const found = await prisma.user.findUnique({
          where: { email: identifier },
          select: { id: true, passwordHash: true, isActive: true },
        });
        const ok = await passwordMatches(credentials.password, found?.isActive ? found.passwordHash : null);
        if (!found || !ok) {
          await loginFailed(identifier, ip);
          throw new Error("Credenciales inválidas.");
        }
        // La contraseña ya es correcta: falta el código. El aviso viaja como mensaje de error de NextAuth.
        const short = (v: string | undefined) => v?.slice(0, 40) || undefined;
        const factor = await secondFactor(
          found.id,
          { code: short(credentials.code), challengeId: short(credentials.challengeId), phone: short(credentials.phone) },
          ip,
        );
        if (factor.status !== "ok") throw new Error(encodeFactor(factor));

        const user = await prisma.user.findUniqueOrThrow({
          where: { id: found.id },
          include: {
            roles: true,
            stallMemberships: { select: { stallId: true } },
            marketMemberships: { select: { marketId: true } },
          },
        });

        await loginSucceeded(identifier);

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: "puestito",
          puestitoRoles: user.roles.map((r) => r.role).join(","),
          puestitoRole: primaryRole(user.roles.map((r) => r.role)) ?? undefined,
          puestitoStallIds: user.stallMemberships.map((m) => m.stallId),
          puestitoMarketIds: user.marketMemberships.map((m) => m.marketId),
        } as User;
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user, account, trigger, session }) {
      // Modo ayudante: entrar no pide nada (solo baja permisos); salir exige la contraseña del dueño.
      if (trigger === "update" && token.provider === "puestito" && token.puestitoUserId) {
        const req = (session ?? {}) as { helper?: unknown; password?: unknown };
        if (req.helper === "enter") token.puestitoHelperMode = true;
        if (req.helper === "exit" && typeof req.password === "string" && token.puestitoHelperMode) {
          const key = `helper-exit:${token.puestitoUserId}`;
          if ((await checkLoginAttempts(key)).allowed) {
            const owner = await prisma.user.findUnique({ where: { id: token.puestitoUserId }, select: { passwordHash: true, isActive: true } });
            if (owner?.isActive && (await bcrypt.compare(req.password, owner.passwordHash))) {
              await recordSuccessfulAttempt(key);
              token.puestitoHelperMode = false;
            } else {
              await recordFailedAttempt(key);
            }
          }
        }
        return token;
      }
      if (user) {
        token.id = user.id;
        token.role = user.role ?? "customer";
        if (account?.provider === "puestito") {
          token.provider = "puestito";
          token.puestitoUserId = user.id;
          token.puestitoRoles = user.puestitoRoles ?? "";
          // Rol principal y alcance: los usa el proxy para redirigir. La API siempre revalida en la base.
          token.puestitoRole = user.puestitoRole;
          token.puestitoStallIds = user.puestitoStallIds ?? [];
          token.puestitoMarketIds = user.puestitoMarketIds ?? [];
        }
      }
      return token;
    },

    async session({ session, token }) {
      session.user = {
        ...session.user,
        id: token.id || "",
        role: token.role,
      };
      if (token.provider === "puestito") {
        const stallIds = token.puestitoStallIds ?? [];
        const marketIds = token.puestitoMarketIds ?? [];
        session.puestito = {
          userId: (token.puestitoUserId as string) ?? "",
          roles: ((token.puestitoRoles as string) ?? "").split(",").filter(Boolean),
          role: token.puestitoRole ?? null,
          stallIds,
          marketIds,
          stallId: stallIds[0] ?? null,
          marketId: marketIds[0] ?? null,
          helperMode: token.puestitoHelperMode === true,
        };
      }

      return session;
    },
  },

  pages: {
    signIn: "/ingresar",
    error: "/ingresar",
  },

  secret: process.env.NEXTAUTH_SECRET,
};
