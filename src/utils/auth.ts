import NextAuth, { NextAuthOptions, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { bagistoFetch } from "@/utils/bagisto";
import { CUSTOMER_LOGIN } from "@/graphql/customer/mutations";
import { prisma } from "@/lib/prisma";
import { BAGISTO_CONFIGURED } from "@/utils/constants";
import bcrypt from "bcryptjs";
import {
  checkLoginAttempts,
  recordFailedAttempt,
  recordSuccessfulAttempt,
  getBlockTimeRemaining,
} from "@/lib/rate-limit";

interface CustomerLoginResponse {
  data?: {
    createCustomerLogin?: {
      customerLogin?: {
        id?: string;
        success?: boolean;
        token?: string;
        apiToken?: string;
        message?: string;
      };
    };
  };
  variables: Record<string, unknown>;
}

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
    // El proveedor de clientes Bagisto solo existe cuando hay backend
    // configurado; sin él, /customer/login redirige a /puesto/login.
    ...(BAGISTO_CONFIGURED
      ? [
          CredentialsProvider({
            name: "Credentials",
            credentials: {
              username: { label: "Email", type: "text" },
              password: { label: "Password", type: "password" },
            },


            authorize: async (credentials): Promise<User | null> => {
              if (!credentials?.username || !credentials?.password) {
                throw new Error("Email and password are required.");
              }

              const input = {
                email: credentials.username,
                password: credentials.password,
              };


              const res = await bagistoFetch<CustomerLoginResponse>({
                query: CUSTOMER_LOGIN,
                variables: { input },
                cache: "no-store",
              });

              const data = res?.body?.data?.createCustomerLogin?.customerLogin;

              if (!data || !data.success || !data.token) {
                throw new Error(data?.message || "Invalid credentials.");
              }

              return {
                id: data.id ?? "",
                email: credentials.username,
                name: credentials.username,
                apiToken: data.apiToken ?? "",
                accessToken: data.token ?? "",
                role: "customer",
              };
            },
          }),
        ]
      : []),

    // ─── Puestito staff (admins, merchants, cashiers) — Neon/PostgreSQL ───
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
        token.apiToken = user.apiToken;
        token.accessToken = user.accessToken;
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
        apiToken: token.apiToken,
        accessToken: token.accessToken,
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
    signIn: "/customer/login",
    error: "/login",
  },

  secret: process.env.NEXTAUTH_SECRET,
};

export const handler = NextAuth(authOptions);