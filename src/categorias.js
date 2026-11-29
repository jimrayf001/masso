export const ordenCategorias = ["vip", "super-premium", "premium", "basica"]

export const infoCategorias = {
  vip: {
    nombre: "👑 Élite",
    fotos: 25,
    historias: 10,
    posicion: "Primera sección del listado, arriba de todas",
  },
  "super-premium": {
    nombre: "✨ Exclusiva",
    fotos: 18,
    historias: 7,
    posicion: "Segunda sección del listado",
  },
  premium: {
    nombre: "⭐ Selecta",
    fotos: 10,
    historias: 4,
    posicion: "Tercera sección del listado",
  },
  basica: {
    nombre: "Esencial",
    fotos: 5,
    historias: 2,
    posicion: "Sección general, al final del listado",
  },
}

export const limitesPorCategoria = Object.fromEntries(
  Object.entries(infoCategorias).map(([clave, info]) => [clave, { fotos: info.fotos, historias: info.historias }])
)
