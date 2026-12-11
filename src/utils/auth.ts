import { NextAuthOptions, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import {
  checkLoginAttempts,
  recordFailedAttempt,
  recordSuccessfulAttempt,
  getBlockTimeRemaining,
} from "@/lib/rate-limit";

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
      },
      authorize: async (credentials): Promise<User | null> => {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email y contraseña son requeridos.");
        }

        const identifier = credentials.email.toLowerCase().trim();

        // Verificar límite de intentos
        const rateCheck = checkLoginAttempts(identifier);
        if (!rateCheck.allowed) {
          const remaining = Math.ceil(getBlockTimeRemaining(rateCheck.blockedUntil!) / 1000);
          throw new Error(`Demasiados intentos. Intenta de nuevo en ${remaining} segundos.`);
        }

        const user = await prisma.user.findUnique({
          where: { email: identifier },
          include: { roles: true },
        });

        if (!user || !user.isActive) {
          recordFailedAttempt(identifier);
          throw new Error("Credenciales inválidas.");
        }

        const ok = await bcrypt.compare(
          credentials.password,
          user.passwordHash,
        );

        if (!ok) {
          recordFailedAttempt(identifier);
          throw new Error("Credenciales inválidas.");
        }

        // Login exitoso, limpiar intentos
        recordSuccessfulAttempt(identifier);

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: "puestito",
          puestitoRoles: user.roles.map((r) => r.role).join(","),
        } as User;
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user, account }) {
      if (user) {
        token.id = user.id;
        token.role = user.role ?? "customer";
        if (account?.provider === "puestito") {
          token.provider = "puestito";
          token.puestitoUserId = user.id;
          token.puestitoRoles = (user as { puestitoRoles?: string }).puestitoRoles ?? "";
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
        session.puestito = {
          userId: (token.puestitoUserId as string) ?? "",
          roles: ((token.puestitoRoles as string) ?? "").split(",").filter(Boolean),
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
