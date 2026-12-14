/**
 * Cuánto vive un QR CoDi de cobro: 6 minutos, el mínimo que acepta Pey.
 * Mientras menos tiempo exista, menos oportunidad hay de que alguien lo reuse o lo copie.
 * (El QR fijo impreso del puesto es aparte: no lleva monto y no caduca.)
 */
export const CODI_QR_TTL_SECONDS = 360;
