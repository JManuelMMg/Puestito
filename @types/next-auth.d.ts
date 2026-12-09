import { DefaultSession } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      firstname?: string;
      lastname?: string;
      token?: string;
      accessToken?: string;
      apiToken?: string;
      role?: string;
    } & DefaultSession['user'];
    puestito?: {
      userId: string;
      roles: string[];
    };
  }

  interface User {
    id: string;
    accessToken?: string;
    apiToken?: string;
    role?: string;
    tokenType?: string;
    expiresIn?: number;
    puestitoRoles?: string;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    accessToken?: string;
    apiToken?: string;
    role?: string;
    id?: string;
    provider?: string;
    puestitoUserId?: string;
    puestitoRoles?: string;
  }
}
