import { supabase } from "./supabaseClient"

export async function registrarEvento(masajista, tipo, opciones = {}) {
  if (!masajista || typeof masajista.id !== "number") return

  if (opciones.unaVezPorSesion) {
    const clave = `masso-evento-${tipo}-${masajista.id}`
    try {
      if (sessionStorage.getItem(clave)) return
      sessionStorage.setItem(clave, "1")
    } catch (e) {}
  }

  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (user && masajista.user_id && user.id === masajista.user_id) return
    await supabase.from("eventos_ficha").insert({ masajista_id: masajista.id, tipo })
  } catch (e) {
    console.error("No se pudo registrar el evento:", e)
  }
}
