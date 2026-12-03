import { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { motion } from "framer-motion"
import { supabase } from "./supabaseClient"
import { limitesPorCategoria } from "./categorias"
import "./PanelMasajista.css"

const serviciosDisponibles = [
  "Oral natural", "Oral mutuo", "Americana", "Americana real", "Anal",
  "Besos en la boca", "Trios", "Fuckface", "Lencería sexy", "Garganta Profunda"
]

const VEINTICUATRO_HORAS = 24 * 60 * 60 * 1000
const LIMITE_VIDEO_MB = 15
const LIMITE_VIDEO_SEGUNDOS = 15

function esVideo(url) {
  return /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url || "")
}

function obtenerDuracion(file) {
  return new Promise((resolve) => {
    const video = document.createElement("video")
    video.preload = "metadata"
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(video.src)
      resolve(video.duration)
    }
    video.onerror = () => resolve(0)
    video.src = URL.createObjectURL(file)
  })
}
function limpiarHistorias(m) {
  const fotos = m.foto_historia || []
  const encuadres = m.historia_encuadre || []
  const fechas = m.historia_fechas || []
  const respaldo = m.historia_actualizada_en
  const resultado = { fotos: [], encuadres: [], fechas: [] }

  fotos.forEach((url, n) => {
    const fecha = fechas[n] || respaldo
    if (!fecha) return
    if (Date.now() - new Date(fecha).getTime() >= VEINTICUATRO_HORAS) return
    resultado.fotos.push(url)
    resultado.encuadres.push(encuadres[n] || { x: 50, y: 50, zoom: 1 })
    resultado.fechas.push(fecha)
  })

  return resultado
}
function PanelMasajista() {
  const navigate = useNavigate()
  const [usuario, setUsuario] = useState(null)
  const [perfil, setPerfil] = useState(null)
  const [masajista, setMasajista] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState("")
  const [subiendoFoto, setSubiendoFoto] = useState(false)
  const [subiendoLocal, setSubiendoLocal] = useState(false)
  const [subiendoHistoria, setSubiendoHistoria] = useState(false)
  const [tienePromo, setTienePromo] = useState(false)
  const [resenas, setResenas] = useState([])
  const [respuestas, setRespuestas] = useState({})
  const [enviandoRespuesta, setEnviandoRespuesta] = useState(null)
  const [historiaAjustando, setHistoriaAjustando] = useState(null)
    const [estadisticas, setEstadisticas] = useState(null)
  const limites = limitesPorCategoria[masajista?.categoria || "basica"] || limitesPorCategoria.basica
  const [form, setForm] = useState({
    nombre: "",
    comuna: "Santiago",
    servicio: "",
    servicios: [],
    precio: "",
    disponible: true,
    foto_perfil: "",
    foto_historia: [],
    fotos_local: [],
    promocion_activa: "",
    descripcion: "",
    whatsapp: "",
    foto_pos_x: 50,
    foto_pos_y: 0,
    foto_zoom: 1,
    historia_encuadre: [],
    historia_fechas: [],
  })

  useEffect(() => {
    cargarDatos()
  }, [])

  const cargarDatos = async () => {
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      navigate("/login")
      return
    }

    setUsuario(user)

    const { data: perfilData } = await supabase
      .from("perfiles")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (!perfilData || perfilData.estado_verificacion !== "aprobado") {
      navigate("/verificacion")
      return
    }

    setPerfil(perfilData)

    const { data: masajistaData } = await supabase
      .from("masajistas")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (masajistaData) {
      setMasajista(masajistaData)
      const historiasLimpias = limpiarHistorias(masajistaData)
      setForm({
        nombre: masajistaData.nombre || "",
        comuna: masajistaData.comuna || "Santiago",
        servicio: masajistaData.servicio || "",
        servicios: masajistaData.servicios || [],
        precio: masajistaData.precio || "",
        disponible: masajistaData.disponible,
        foto_perfil: masajistaData.foto_perfil || "",
        foto_historia: historiasLimpias.fotos,
        fotos_local: masajistaData.fotos_local || [],
        promocion_activa: masajistaData.promocion_activa || "",
        descripcion: masajistaData.descripcion || "",
        whatsapp: masajistaData.whatsapp || "",
        foto_pos_x: masajistaData.foto_pos_x ?? 50,
        foto_pos_y: masajistaData.foto_pos_y ?? 0,
        foto_zoom: masajistaData.foto_zoom ?? 1,
        historia_encuadre: historiasLimpias.encuadres,
        historia_fechas: historiasLimpias.fechas,
      })
      setTienePromo(!!masajistaData.promocion_activa)

      const { data: resenasData } = await supabase
        .from("resenas")
        .select("*")
        .eq("masajista_id", masajistaData.id)
        .order("created_at", { ascending: false })

      setResenas(resenasData || [])
      
      const { data: statsData } = await supabase.rpc("estadisticas_ficha", {
        p_masajista_id: masajistaData.id,
        p_dias: 30,
      })
      setEstadisticas(statsData?.[0] || null)
    } else if (perfilData) {
      setForm(f => ({ ...f, nombre: perfilData.nombre || "" }))
    }

    setCargando(false)
  }

  const manejarCambio = (e) => {
    const { name, value, type, checked } = e.target
    setForm(f => ({ ...f, [name]: type === "checkbox" ? checked : value }))
  }

  const toggleServicio = (servicio) => {
    setForm(f => {
      const yaEsta = f.servicios.includes(servicio)
      const nuevos = yaEsta
        ? f.servicios.filter(s => s !== servicio)
        : [...f.servicios, servicio]
      return { ...f, servicios: nuevos, servicio: nuevos.join(" · ") }
    })
  }
  const comprimirImagen = (file) => {
    return new Promise((resolve) => {
      if (!file.type.startsWith("image/") || file.type === "image/gif") {
        resolve(file)
        return
      }

      const img = new Image()
      const url = URL.createObjectURL(file)

      img.onload = () => {
        const MAXIMO = 1600
        let ancho = img.width
        let alto = img.height

        if (ancho > MAXIMO || alto > MAXIMO) {
          const escala = MAXIMO / Math.max(ancho, alto)
          ancho = Math.round(ancho * escala)
          alto = Math.round(alto * escala)
        }

        const canvas = document.createElement("canvas")
        canvas.width = ancho
        canvas.height = alto
        const ctx = canvas.getContext("2d")
        ctx.fillStyle = "#000000"
        ctx.fillRect(0, 0, ancho, alto)
        ctx.drawImage(img, 0, 0, ancho, alto)

        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url)
          if (!blob || blob.size >= file.size) {
            resolve(file)
            return
          }
          const nombre = file.name.replace(/\.[^.]+$/, "") + ".jpg"
          resolve(new File([blob], nombre, { type: "image/jpeg" }))
        }, "image/jpeg", 0.82)
      }

      img.onerror = () => {
        URL.revokeObjectURL(url)
        resolve(file)
      }

      img.src = url
    })
  }
const aplicarMarcaAgua = (file) => {
    return new Promise((resolve, reject) => {
      const img = new Image()
      const url = URL.createObjectURL(file)

      img.onload = () => {
        const canvas = document.createElement("canvas")
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext("2d")

        ctx.drawImage(img, 0, 0)

        ctx.save()
        ctx.translate(canvas.width / 2, canvas.height / 2)
        ctx.rotate(-Math.PI / 8)
        ctx.font = `bold ${Math.round(canvas.width / 8)}px sans-serif`
        ctx.fillStyle = "rgba(255, 255, 255, 0.28)"
        ctx.strokeStyle = "rgba(0, 0, 0, 0.15)"
        ctx.lineWidth = 2
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.strokeText("MASSO", 0, 0)
        ctx.fillText("MASSO", 0, 0)
        ctx.restore()

        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url)
          if (blob) {
            resolve(new File([blob], file.name, { type: file.type }))
          } else {
            reject(new Error("No se pudo procesar la imagen"))
          }
        }, file.type)
      }

      img.onerror = () => {
        URL.revokeObjectURL(url)
        reject(new Error("No se pudo cargar la imagen"))
      }

      img.src = url
    })
  }

  const subirArchivo = async (file, carpeta) => {
    let archivoFinal = await comprimirImagen(file)

    if (carpeta === "local") {
      try {
        archivoFinal = await aplicarMarcaAgua(archivoFinal)
      } catch (err) {
        console.error("Error al aplicar marca de agua:", err)
      }
    }

    const nombreArchivo = `${usuario.id}/${carpeta}/${Date.now()}-${archivoFinal.name}`
    const { error } = await supabase.storage
      .from("fotos-masajistas")
      .upload(nombreArchivo, archivoFinal)

    if (error) throw error

    const { data } = supabase.storage
      .from("fotos-masajistas")
      .getPublicUrl(nombreArchivo)

    return data.publicUrl
  }

  const manejarFotoPerfil = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    setSubiendoFoto(true)
    try {
      const url = await subirArchivo(file, "perfil")
      setForm(f => ({ ...f, foto_perfil: url, foto_pos_x: 50, foto_pos_y: 0, foto_zoom: 1 }))
    } catch (err) {
      alert("Error al subir la foto: " + err.message)
    }
    setSubiendoFoto(false)
  }

  const manejarFotosHistoria = async (e) => {
    const files = Array.from(e.target.files)
    if (files.length === 0) return

    if (form.foto_historia.length + files.length > limites.historias) {
      alert(`Tu plan permite hasta ${limites.historias} historias. Elimina alguna antes de subir más.`)
      return
    }

    for (const file of files) {
      if (file.type.startsWith("video/")) {
        if (file.size > LIMITE_VIDEO_MB * 1024 * 1024) {
          alert(`El video "${file.name}" pesa más de ${LIMITE_VIDEO_MB} MB. Prueba con uno más corto o de menor calidad.`)
          return
        }
        const duracion = await obtenerDuracion(file)
        if (duracion > LIMITE_VIDEO_SEGUNDOS + 0.5) {
          alert(`El video "${file.name}" dura más de ${LIMITE_VIDEO_SEGUNDOS} segundos. Recórtalo antes de subirlo.`)
          return
        }
      }
    }

    setSubiendoHistoria(true)
    try {
      const nuevasUrls = []
      for (const file of files) {
        const url = await subirArchivo(file, "historia")
        nuevasUrls.push(url)
      }
      setForm(f => {
        const actuales = f.foto_historia.map((_, n) => f.historia_encuadre[n] || { x: 50, y: 50, zoom: 1 })
        return {
          ...f,
          foto_historia: [...f.foto_historia, ...nuevasUrls],
          historia_encuadre: [...actuales, ...nuevasUrls.map(() => ({ x: 50, y: 50, zoom: 1 }))],
                    historia_fechas: [
            ...f.foto_historia.map((_, n) => f.historia_fechas[n] || new Date().toISOString()),
            ...nuevasUrls.map(() => new Date().toISOString()),
          ],
        }
      })
    } catch (err) {
      alert("Error al subir imágenes: " + err.message)
    }
    setSubiendoHistoria(false)
  }

  const quitarFotoHistoria = (index) => {
    setHistoriaAjustando(null)
    setForm(f => ({
      ...f,
      foto_historia: f.foto_historia.filter((_, i) => i !== index),
      historia_encuadre: f.historia_encuadre.filter((_, i) => i !== index),
            historia_fechas: f.historia_fechas.filter((_, i) => i !== index),
    }))
  }

  const encuadreDeHistoria = (n) => form.historia_encuadre[n] || { x: 50, y: 50, zoom: 1 }

  const cambiarEncuadreHistoria = (campo, valor) => {
    setForm(f => {
      const lista = f.foto_historia.map((_, n) => f.historia_encuadre[n] || { x: 50, y: 50, zoom: 1 })
      lista[historiaAjustando] = { ...lista[historiaAjustando], [campo]: Number(valor) }
      return { ...f, historia_encuadre: lista }
    })
  }

  const manejarFotosLocal = async (e) => {
    const files = Array.from(e.target.files)
    if (files.length === 0) return

    if (form.fotos_local.length + files.length > limites.fotos) {
      alert(`Tu plan permite hasta ${limites.fotos} fotos en la ficha. Elimina alguna antes de subir más.`)
      return
    }

    setSubiendoLocal(true)
    try {
      const nuevasUrls = []
      for (const file of files) {
        const url = await subirArchivo(file, "local")
        nuevasUrls.push(url)
      }
      setForm(f => ({ ...f, fotos_local: [...f.fotos_local, ...nuevasUrls] }))
    } catch (err) {
      alert("Error al subir fotos: " + err.message)
    }
    setSubiendoLocal(false)
  }

  const quitarFotoLocal = (index) => {
    setForm(f => ({
      ...f,
      fotos_local: f.fotos_local.filter((_, i) => i !== index)
    }))
  }

  const guardarPerfil = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setMensaje("")

    const historiaCambio = JSON.stringify(form.foto_historia) !== JSON.stringify(masajista?.foto_historia || [])

    const datos = {
      user_id: usuario.id,
      nombre: form.nombre,
      comuna: form.comuna,
      servicio: form.servicio,
      servicios: form.servicios,
      precio: parseInt(form.precio),
      disponible: form.disponible,
      foto_perfil: form.foto_perfil,
      foto_historia: form.foto_historia.length > 0 ? form.foto_historia : null,
      fotos_local: form.fotos_local,
      promocion_activa: tienePromo ? form.promocion_activa : null,
      descripcion: form.descripcion,
      whatsapp: form.whatsapp,
      foto_pos_x: Number(form.foto_pos_x),
      foto_pos_y: Number(form.foto_pos_y),
      foto_zoom: Number(form.foto_zoom),
      historia_encuadre: form.foto_historia.map((_, n) => form.historia_encuadre[n] || { x: 50, y: 50, zoom: 1 }),
            historia_fechas: form.foto_historia.map((_, n) => form.historia_fechas[n] || new Date().toISOString()),
      ...(historiaCambio && form.foto_historia.length > 0 ? { historia_actualizada_en: new Date().toISOString() } : {}),
    }

    let error
    if (masajista) {
      const res = await supabase.from("masajistas").update(datos).eq("user_id", usuario.id).select()
      error = res.error
    } else {
      const res = await supabase.from("masajistas").insert(datos).select()
      error = res.error
    }

    setGuardando(false)

    if (error) {
      setMensaje("Error al guardar: " + error.message)
    } else {
      setMensaje("¡Perfil guardado correctamente!")
      cargarDatos()
    }
  }

  const cerrarSesion = async () => {
    await supabase.auth.signOut()
    navigate("/login")
  }

  const enviarRespuesta = async (resenaId) => {
    const texto = respuestas[resenaId]
    if (!texto || texto.trim() === "") return

    setEnviandoRespuesta(resenaId)

    const { error } = await supabase
      .from("resenas")
      .update({ respuesta_masajista: texto })
      .eq("id", resenaId)

    setEnviandoRespuesta(null)

    if (!error) {
      setResenas(rs => rs.map(r => r.id === resenaId ? { ...r, respuesta_masajista: texto } : r))
    }
  }

  if (cargando) {
    return (
      <div className="panel-loading">
        <p>Cargando...</p>
      </div>
    )
  }

  return (
    <div className="panel-page">
      <nav className="panel-navbar">
        <div className="logo-lineas">
          <span className="linea-logo small" />
          <span className="logo-texto small">MASSO</span>
          <span className="linea-logo small" />
        </div>
        <div className="panel-nav-right">
          <span className="panel-nombre">{perfil?.nombre}</span>
          <button className="btn-salir" onClick={cerrarSesion}>Cerrar sesión</button>
        </div>
      </nav>

      <div className="panel-content">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <h1 className="panel-titulo-dorado">💆 Mi perfil</h1>
          <p className="panel-sub">
            {masajista ? "Edita la información que ven los clientes" : "Completa tu perfil para empezar a recibir clientes"}
          </p>

          {masajista && (
            <div className={`categoria-actual categoria-actual-${masajista.categoria || "basica"}`}>
              <span className="categoria-actual-nombre">
                {masajista.categoria === "vip" && "👑 Plan Élite"}
                {masajista.categoria === "super-premium" && "✨ Plan Exclusiva"}
                {masajista.categoria === "premium" && "⭐ Plan Selecta"}
                {(!masajista.categoria || masajista.categoria === "basica") && "Plan Esencial"}
              </span>
              <span className="categoria-actual-limites">
                {limitesPorCategoria[masajista.categoria || "basica"].fotos} fotos de ficha · {limitesPorCategoria[masajista.categoria || "basica"].historias} imágenes de historia
              </span>
            </div>
          )}
          {estadisticas && (
            <div className="stats-masajista">
              <p className="stats-masajista-titulo">Tu ficha en los últimos 30 días</p>
              <div className="stats-masajista-grid">
                <div className="stat-m">
                  <span className="stat-m-numero">{estadisticas.visitas}</span>
                  <span className="stat-m-label">👁 Visitas</span>
                </div>
                <div className="stat-m">
                  <span className="stat-m-numero">{estadisticas.whatsapp}</span>
                  <span className="stat-m-label">💬 Contactos por WhatsApp</span>
                </div>
                <div className="stat-m">
                  <span className="stat-m-numero">{estadisticas.historias}</span>
                  <span className="stat-m-label">🎞 Vistas de historias</span>
                </div>
                <div className="stat-m">
                  <span className="stat-m-numero">{estadisticas.favoritos}</span>
                  <span className="stat-m-label">♡ En favoritos</span>
                </div>
              </div>
              {estadisticas.visitas > 0 && (
                <p className="stats-masajista-nota">
                  El {Math.round((estadisticas.whatsapp / estadisticas.visitas) * 100)}% de quienes vieron tu ficha te escribió por WhatsApp.
                </p>
              )}
            </div>
          )}
          <div className="panel-grid">
            <div className="panel-card">
              <h3 className="panel-card-titulo">Información pública</h3>

              <form id="form-perfil" onSubmit={guardarPerfil} className="panel-form">
                <label>Foto de perfil</label>
                <div className="upload-foto-perfil">
                  {form.foto_perfil && (
                    <img src={form.foto_perfil} alt="Perfil" className="preview-foto-perfil" />
                  )}
                  <label className="btn-upload">
                    {subiendoFoto ? "Subiendo..." : form.foto_perfil ? "Cambiar foto" : "Subir foto"}
                    <input type="file" accept="image/*" onChange={manejarFotoPerfil} hidden disabled={subiendoFoto} />
                  </label>
                </div>
                {form.foto_perfil && (
                  <div className="encuadre-box">
                    <p className="encuadre-titulo">Ajusta cómo se ve tu foto en el círculo</p>
                    <div className="encuadre-circulo">
                      <img
                        src={form.foto_perfil}
                        alt="Vista previa"
                        style={{
                          objectPosition: `${form.foto_pos_x}% ${form.foto_pos_y}%`,
                          transform: `scale(${form.foto_zoom})`,
                          transformOrigin: `${form.foto_pos_x}% ${form.foto_pos_y}%`,
                        }}
                      />
                    </div>

                    <label className="encuadre-control">
                      <span>Horizontal</span>
                      <input type="range" name="foto_pos_x" min="0" max="100" value={form.foto_pos_x} onChange={manejarCambio} />
                    </label>

                    <label className="encuadre-control">
                      <span>Vertical</span>
                      <input type="range" name="foto_pos_y" min="0" max="100" value={form.foto_pos_y} onChange={manejarCambio} />
                    </label>

                    <label className="encuadre-control">
                      <span>Zoom</span>
                      <input type="range" name="foto_zoom" min="1" max="2.5" step="0.05" value={form.foto_zoom} onChange={manejarCambio} />
                    </label>

                    <button
                      type="button"
                      className="encuadre-reset"
                      onClick={() => setForm(f => ({ ...f, foto_pos_x: 50, foto_pos_y: 0, foto_zoom: 1 }))}
                    >
                      Restablecer
                    </button>
                  </div>
                )}
                <label>Nombre a mostrar: <span className="campo-ejemplo">Colocar nombre y edad, ejemplo "Sirena 18"</span></label>
                <input
                  type="text"
                  name="nombre"
                  value={form.nombre}
                  onChange={manejarCambio}
                  placeholder="Ej: Valentina R."
                  required
                />

                <label>Comuna donde atiendes</label>
                <select name="comuna" value={form.comuna} onChange={manejarCambio}>
                  <option>Santiago</option>
                  <option>Providencia</option>
                  <option>Las Condes</option>
                  <option>Ñuñoa</option>
                  <option>Vitacura</option>
                  <option>Maipú</option>
                  <option>La Florida</option>
                </select>

                <label>Servicios que ofreces (elige los que apliquen)</label>
                <div className="servicios-checkboxes">
                  {serviciosDisponibles.map(s => (
                    <label key={s} className="servicio-checkbox">
                      <input
                        type="checkbox"
                        checked={form.servicios.includes(s)}
                        onChange={() => toggleServicio(s)}
                      />
                      {s}
                    </label>
                  ))}
                </div>

                <label>Descripción de tu servicio <span className="campo-ejemplo">Texto a colocar: Años: 00; Altura: 0,00 CM; Peso: 00 KG; Medidas: 90-60-90; Nacionalidad: xxx; Cabello (color); Ojos (color); Piel (color); Depilación (ejemplo full o con vellos suaves); Cuerpo: Delgada, XL, Atletica; Busto: Mediano, grande, chico; Cola: Mediana, grande, chica; Estilo: Milf, Teen, Natural; Descripción de tu servicio, ejemplo: Soy xxx, una joven hermosa, elegante y muy relajada, amante del buen sexo, de mente abierta... Si buscas una experiencia realmente sensual, llena de pasión, conexión y placer sin prisas... Estoy aquí para cumplir tus fantasías</span></label>
                <textarea
                  name="descripcion"
                  value={form.descripcion}
                  onChange={manejarCambio}
                  placeholder="Cuéntale a tus clientes sobre tu experiencia, técnica, ambiente del local, lo que los hace especiales..."
                  rows={4}
                  maxLength={500}
                />

                <label>Número de WhatsApp con el +569:</label>
                <input
                  type="tel"
                  name="whatsapp"
                  value={form.whatsapp}
                  onChange={manejarCambio}
                  placeholder="Ej: +56912345678"
                />

                <label>Precio por hora en pesos chilenos (CLP)</label>
                <input
                  type="number"
                  name="precio"
                  value={form.precio}
                  onChange={manejarCambio}
                  placeholder="Ej: 45000"
                  required
                />

                <div className={`panel-switch-destacado ${form.disponible ? "switch-on" : "switch-off"}`}>
                  <label className="switch-label-destacado">
                    <input
                      type="checkbox"
                      name="disponible"
                      checked={form.disponible}
                      onChange={manejarCambio}
                    />
                    <span className="switch-slider-grande"></span>
                    <div className="switch-texto">
                      <span className="switch-titulo">
                        {form.disponible ? "🟢 Estás en línea" : "⚪ Estás ocupada"}
                      </span>
                      <span className="switch-sub">
                        {form.disponible ? "Los clientes te ven disponible ahora" : "No apareces como disponible"}
                      </span>
                    </div>
                  </label>
                </div>

                <div className="panel-switch">
                  <label className="switch-label">
                    <input
                      type="checkbox"
                      checked={tienePromo}
                      onChange={(e) => setTienePromo(e.target.checked)}
                    />
                    <span className="switch-slider"></span>
                    Tengo una promoción activa
                  </label>
                </div>

                {tienePromo && (
                  <>
                    <label>Describe tu promoción</label>
                    <input
                      type="text"
                      name="promocion_activa"
                      value={form.promocion_activa}
                      onChange={manejarCambio}
                      placeholder="Ej: 20% dcto esta semana"
                      maxLength={60}
                    />
                  </>
                )}

              </form>
            </div>

            <div className="panel-card panel-preview">
              <h3 className="panel-card-titulo">Así te ven los clientes</h3>

              <p className="preview-etiqueta">Tu tarjeta en el listado</p>
              <div className={`card card-poster preview-poster ${form.disponible ? "neon-verde" : "neon-rojo"}`}>
                {form.foto_perfil ? (
                  <img src={form.foto_perfil} alt="Vista previa" className="card-poster-img" />
                ) : (
                  <div className="avatar-placeholder card-poster-img">
                    <span>{(form.nombre || "?").split(" ").map(p => p[0]).join("").slice(0, 2).toUpperCase()}</span>
                  </div>
                )}
                <div className="card-poster-overlay" />
                {tienePromo && form.promocion_activa && (
                  <span className="badge-promo-icono">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="8" width="18" height="4" rx="1"/>
                      <path d="M12 8v13"/>
                      <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/>
                      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>
                    </svg>
                  </span>
                )}
                <div className="card-poster-info">
                  <h3 className="card-poster-nombre">{form.nombre || "Tu nombre"}</h3>
                  <p className="card-poster-comuna">📍 {form.comuna}</p>
                </div>
              </div>
              <p className="preview-nota">
                {form.disponible ? "Borde verde: apareces en línea" : "Borde rojo: apareces ocupada"}
              </p>

              {form.foto_perfil && (
                <>
                  <p className="preview-etiqueta">Tu foto en la ficha</p>
                  <div className="encuadre-circulo preview-circulo">
                    <img
                      src={form.foto_perfil}
                      alt="Vista previa del círculo"
                      style={{
                        objectPosition: `${form.foto_pos_x}% ${form.foto_pos_y}%`,
                        transform: `scale(${form.foto_zoom})`,
                        transformOrigin: `${form.foto_pos_x}% ${form.foto_pos_y}%`,
                      }}
                    />
                  </div>
                </>
              )}

              <p className="preview-etiqueta">Tu precio</p>
              <p className="preview-precio-grande">
                $ {form.precio ? parseInt(form.precio).toLocaleString("es-CL") : "0"} <span>/ 1 h</span>
              </p>
            </div>
          </div>

          <div className="panel-card panel-card-full">
            <h3 className="panel-card-titulo">Historias ({form.foto_historia.length}/{limites.historias})</h3>
                  <p className="panel-card-desc">Estas imágenes o videos aparecen cuando alguien hace clic en tu círculo en el carrusel de historias. Tu plan permite hasta {limites.historias}, y cada una dura 24 horas desde que la subes. Los videos deben ser en formato MP4 o MOV, de máximo 15 segundos y 15 MB.</p>

            <div className="fotos-historia-grid">
              {form.foto_historia.map((url, i) => {
                const e = encuadreDeHistoria(i)
                return (
                  <div key={i} className="historia-item-wrap">
                    <div className="foto-historia-item">
                      {esVideo(url) ? (
                        <video
                          src={url}
                          muted
                          playsInline
                          loop
                          autoPlay
                          preload="metadata"
                          style={{
                            objectPosition: `${e.x}% ${e.y}%`,
                            transform: `scale(${e.zoom})`,
                            transformOrigin: `${e.x}% ${e.y}%`,
                          }}
                        />
                      ) : (
                        <img
                          src={url}
                          alt={`Historia ${i + 1}`}
                          style={{
                            objectPosition: `${e.x}% ${e.y}%`,
                            transform: `scale(${e.zoom})`,
                            transformOrigin: `${e.x}% ${e.y}%`,
                          }}
                        />
                      )}
                      {esVideo(url) && <span className="historia-tipo">▶ Video</span>}
                      <button type="button" className="btn-quitar-foto" onClick={() => quitarFotoHistoria(i)}>✕</button>
                                            <span className="historia-vence">
                        {(() => {
                          const fecha = form.historia_fechas[i]
                          if (!fecha) return "Nueva"
                          const horas = Math.ceil((VEINTICUATRO_HORAS - (Date.now() - new Date(fecha).getTime())) / 3600000)
                          return horas <= 1 ? "Vence en menos de 1 h" : `Vence en ${horas} h`
                        })()}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={historiaAjustando === i ? "btn-ajustar-historia btn-ajustar-activo" : "btn-ajustar-historia"}
                      onClick={() => setHistoriaAjustando(historiaAjustando === i ? null : i)}
                    >
                      {historiaAjustando === i ? "Cerrar" : "Ajustar"}
                    </button>
                  </div>
                )
              })}
            </div>

            {historiaAjustando !== null && form.foto_historia[historiaAjustando] && (
              <div className="encuadre-box encuadre-box-historia">
                <p className="encuadre-titulo">Ajusta cómo se ve la historia {historiaAjustando + 1}</p>
                <div className="encuadre-historia">
                  {esVideo(form.foto_historia[historiaAjustando]) ? (
                    <video
                      src={form.foto_historia[historiaAjustando]}
                      muted
                      playsInline
                      loop
                      autoPlay
                      style={{
                        objectPosition: `${encuadreDeHistoria(historiaAjustando).x}% ${encuadreDeHistoria(historiaAjustando).y}%`,
                        transform: `scale(${encuadreDeHistoria(historiaAjustando).zoom})`,
                        transformOrigin: `${encuadreDeHistoria(historiaAjustando).x}% ${encuadreDeHistoria(historiaAjustando).y}%`,
                      }}
                    />
                  ) : (
                    <img
                      src={form.foto_historia[historiaAjustando]}
                      alt="Vista previa de la historia"
                      style={{
                        objectPosition: `${encuadreDeHistoria(historiaAjustando).x}% ${encuadreDeHistoria(historiaAjustando).y}%`,
                        transform: `scale(${encuadreDeHistoria(historiaAjustando).zoom})`,
                        transformOrigin: `${encuadreDeHistoria(historiaAjustando).x}% ${encuadreDeHistoria(historiaAjustando).y}%`,
                      }}
                    />
                  )}
                </div>

                {encuadreDeHistoria(historiaAjustando).zoom === 1 && (
                  <p className="encuadre-ayuda">Si la foto no se mueve hacia algún lado, aumenta primero el zoom.</p>
                )}

                <label className="encuadre-control encuadre-control-libre">
                  <span>Horizontal</span>
                  <input type="range" min="0" max="100" value={encuadreDeHistoria(historiaAjustando).x} onChange={(ev) => cambiarEncuadreHistoria("x", ev.target.value)} />
                </label>

                <label className="encuadre-control encuadre-control-libre">
                  <span>Vertical</span>
                  <input type="range" min="0" max="100" value={encuadreDeHistoria(historiaAjustando).y} onChange={(ev) => cambiarEncuadreHistoria("y", ev.target.value)} />
                </label>

                <label className="encuadre-control encuadre-control-libre">
                  <span>Zoom</span>
                  <input type="range" min="1" max="2.5" step="0.05" value={encuadreDeHistoria(historiaAjustando).zoom} onChange={(ev) => cambiarEncuadreHistoria("zoom", ev.target.value)} />
                </label>

                <div className="encuadre-botones">
                  <button type="button" className="encuadre-reset" onClick={() => { cambiarEncuadreHistoria("x", 50); cambiarEncuadreHistoria("y", 50); cambiarEncuadreHistoria("zoom", 1) }}>
                    Restablecer
                  </button>
                  <button type="button" className="encuadre-reset" onClick={() => setHistoriaAjustando(null)}>
                    Listo
                  </button>
                </div>
              </div>
            )}

            {form.foto_historia.length < limites.historias && (
              <label className="btn-upload">
                {subiendoHistoria ? "Subiendo..." : "Agregar foto o video"}
                <input
                  type="file"
                  accept="image/*,video/mp4,video/quicktime,video/webm"
                  multiple
                  onChange={manejarFotosHistoria}
                  hidden
                  disabled={subiendoHistoria}
                />
              </label>
            )}
          </div>

          <div className="panel-card panel-card-full">
             <h3 className="panel-card-titulo">Fotos de la ficha ({form.fotos_local.length}/{limites.fotos})</h3>
            <p className="panel-card-desc">Carga tus fotos mas sensuales:</p>

            <div className="fotos-local-grid">
              {form.fotos_local.map((url, i) => (
                <div key={i} className="foto-local-item">
                  <img src={url} alt={`Local ${i + 1}`} />
                  <button type="button" className="btn-quitar-foto" onClick={() => quitarFotoLocal(i)}>✕</button>
                </div>
              ))}
            </div>

            {form.fotos_local.length < limites.fotos && (
              <label className="btn-upload">
                {subiendoLocal ? "Subiendo..." : "Agregar fotos"}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={manejarFotosLocal}
                  hidden
                  disabled={subiendoLocal}
                />
              </label>
            )}

          </div>

          <div className="panel-guardar-final">
            {mensaje && (
              <p className={mensaje.includes("Error") ? "panel-error" : "panel-exito"}>
                {mensaje}
              </p>
            )}
            <button type="submit" form="form-perfil" className="btn-primary large full" disabled={guardando}>
              {guardando ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>

          <div className="panel-card panel-card-full">
            <h3 className="panel-card-titulo">Reseñas de clientes ({resenas.length})</h3>

            {resenas.length === 0 ? (
              <p className="panel-card-desc">Aún no has recibido reseñas.</p>
            ) : (
              <div className="resenas-panel-lista">
                {resenas.map((r) => (
                  <div key={r.id} className="resena-panel-item">
                    <div className="resena-panel-header">
                      <span className="resena-panel-nombre">{r.cliente_nombre}</span>
                      <span className="resena-panel-estrellas">{"★".repeat(r.calificacion)}{"☆".repeat(5 - r.calificacion)}</span>
                    </div>
                    {r.comentario && <p className="resena-panel-comentario">{r.comentario}</p>}

                    {r.respuesta_masajista ? (
                      <div className="resena-panel-respuesta-existente">
                        <span className="resena-panel-respuesta-label">Tu respuesta:</span>
                        <p>{r.respuesta_masajista}</p>
                      </div>
                    ) : (
                      <div className="resena-panel-responder">
                        <textarea
                          placeholder="Responder a esta reseña..."
                          value={respuestas[r.id] || ""}
                          onChange={(e) => setRespuestas(rs => ({ ...rs, [r.id]: e.target.value }))}
                          rows={2}
                        />
                        <button
                          className="btn-upload"
                          onClick={() => enviarRespuesta(r.id)}
                          disabled={enviandoRespuesta === r.id}
                        >
                          {enviandoRespuesta === r.id ? "Enviando..." : "Responder"}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  )
}

export default PanelMasajista
