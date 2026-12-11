import { IMAGES } from "@/utils/constants";

export const staticSeo = {
  default: {
    title: "Puestito",
    description: "El poder de tu negocio: cobra con CoDi, controla ventas, inventario y caja en tu puesto del mercado.",
    image: IMAGES.logo,
    canonical: "/",
  },
  register : {
    title: "Register",
    description: "Registra tu puesto en Puestito",
    image: IMAGES.logo,
    canonical: "/customer/register",
  },
  login: {
    title: "Login",
    description: "Inicia sesión en Puestito",
    image: IMAGES.logo,
    canonical: "/customer/login",
  },
  forget:{
    title: "Forget Password",
  description: "Recover your account by resetting your password.",
  image: IMAGES.logo,
  canonical: "/customer/forget-password",
  }
};
