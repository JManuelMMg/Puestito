# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Compradores:** personas que compran en mercados populares, tianguis y puestos de México. Buscan un producto, comparan precios entre puestos, ubican el mercado o el puesto, piden en línea y recogen en el puesto.
- **Vendedores (comerciantes):** dueños o ayudantes de un puesto. Usan el teléfono en el puesto, a menudo con una mano y con prisa: cobran (efectivo, CoDi, tarjeta), llevan inventario, caja, pedidos y clientes. Muchos no son expertos en apps.
- **Administradores de mercado:** supervisan mercados, puestos, ventas y reportes.

## Product Purpose
Digitalizar el comercio popular de México: que el puesto del mercado tenga punto de venta, cobro con CoDi sin comisiones por transacción e inventario, y que el comprador pueda encontrar y pedir productos de mercados reales para recoger en el puesto.

## Positioning
Hecho para el mercado y el tianguis, no para la tienda formal: cobro CoDi vía PEY, venta por peso, mapa y ruta al puesto dentro de la app, y Canelito, un asistente con voz que habla como alguien del mercado.

## Operating Context
- El vendedor trabaja de pie en el puesto, con ruido, sol y poca señal; la pantalla de cobro debe resolverse en segundos.
- El comprador llega desde el celular, muchas veces ya en camino al mercado.
- La portada atiende a ambos por igual: "Quiero comprar" y "Tengo un puesto".

## Capabilities and Constraints
- Next.js 16 (App Router, `src/proxy.ts` como middleware), Tailwind 4, Prisma + Postgres (Neon), next-auth.
- Pagos: CoDi vía PEY (requiere cuenta CoDi vinculada a la API key), tarjeta vía Stripe Checkout.
- Mapas: Google Maps / Routes con respaldo Leaflet + OSRM; todo dentro de la app, nunca enviar a Google Maps.
- Canelito (chat + voz): solo dentro de Puestito, sin enlaces ni servicios externos. Puede ejecutar acciones, siempre con confirmación explícita del usuario:
  - comprador: agregar/quitar productos del carrito;
  - vendedor: ajustar inventario y precios, activar/desactivar productos, cambiar el estado de pedidos, preparar un cobro (el cobro final lo hace el vendedor).
- App móvil Flutter consume la misma API (encabezado `X-Puestito-Client: mobile`).

## Brand Commitments
- Nombre: Puestito. Lema en uso: "El poder de tu negocio, en la palma de tu mano".
- Logo: `public/brand/logo-transparent.png` (derivado de `src/assets/img/ico/ico.jpg`), componente `BrandLogo`.
- Canelito, el perrito mascota, es parte de la identidad y aparece fuera del chat (portada, login). Assets en `public/image/canelito-*`.
- Paleta terracota y crema obligatoria: terracota `#B75D29`, café oscuro `#302D24`, crema `#F7F0E4` / `#F3E9D7`, ámbar `#D99D48`.
- Voz: español mexicano, cálido y cercano, sin tecnicismos.

## Evidence on Hand
- Datos reales de mercados, puestos y productos en la base de datos (semilla de demo).
- Imágenes de Canelito en `public/image/` (incluye GIFs animados) y de mercados/productos en `public/image/markets`, `public/image/products`.
- No hay testimonios, cifras de clientes ni prensa: no inventarlos.

## Product Principles
1. El puesto primero: cada pantalla del vendedor se resuelve con pocos toques y en condiciones reales de mercado.
2. Todo dentro de Puestito: rutas, pagos y asistente sin mandar fuera de la app.
3. Nada de cifras ni promesas inventadas; solo datos reales.
4. Cercano, no corporativo: suena y se ve como el mercado, no como un banco.

## Accessibility & Inclusion
- Uso en exteriores: alto contraste y objetivos táctiles grandes.
- Respetar `prefers-reduced-motion` en toda animación.
- Usuarios con poca experiencia digital: textos claros y acciones confirmables.
