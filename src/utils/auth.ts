import NextAuth, { NextAuthOptions, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },

  providers: [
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
        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase().trim() },
          include: { roles: true },
        });
        if (!user || !user.isActive) {
          throw new Error("Credenciales inválidas.");
        }
        const ok = await bcrypt.compare(
          credentials.password,
          user.passwordHash,
        );
        if (!ok) throw new Error("Credenciales inválidas.");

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
        token.role = user.role ?? "puestito";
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
    signIn: "/puesto/login",
    error: "/puesto/login",
  },

  secret: process.env.NEXTAUTH_SECRET,
};

export const handler = NextAuth(authOptions);
