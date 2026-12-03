import { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { motion } from "framer-motion"
import { supabase } from "./supabaseClient"
import { ordenCategorias, infoCategorias } from "./categorias"
import "./PanelAdmin.css"

function iniciales(nombre) {
  return nombre
    .split(" ")
    .map(p => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

function PanelAdmin() {
  const navigate = useNavigate()
  const [perfil, setPerfil] = useState(null)
  const [masajistas, setMasajistas] = useState([])
  const [pendientes, setPendientes] = useState([])
  const [mensajesContacto, setMensajesContacto] = useState([])
    const [estadisticasTodas, setEstadisticasTodas] = useState([])
  const [diasStats, setDiasStats] = useState(30)

  useEffect(() => {
    if (vista !== "estadisticas") return
    const cargar = async () => {
      const { data } = await supabase.rpc("estadisticas_todas", { p_dias: diasStats })
      setEstadisticasTodas(data || [])
    }
    cargar()
  }, [vista, diasStats])
  const [cargando, setCargando] = useState(true)
  const [filtro, setFiltro] = useState("todas")
  const [busqueda, setBusqueda] = useState("")
  const [vista, setVista] = useState("verificaciones")
  const [cargandoDoc, setCargandoDoc] = useState(null)

  useEffect(() => {
    verificarAcceso()
  }, [])

  const verificarAcceso = async () => {
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      navigate("/login")
      return
    }

    const { data: perfilData } = await supabase
      .from("perfiles")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (perfilData?.rol !== "admin") {
      navigate("/")
      return
    }

    setPerfil(perfilData)
    cargarTodo()
  }

  const cargarTodo = async () => {
    const { data: masajistasData } = await supabase
      .from("masajistas")
      .select("*")
      .order("created_at", { ascending: false })

    const { data: pendientesData } = await supabase
      .from("perfiles")
      .select("*")
      .eq("rol", "masajista")
      .in("estado_verificacion", ["pendiente", "en_revision", "rechazado"])
      .order("created_at", { ascending: false })

    const { data: mensajesData } = await supabase
      .from("mensajes_contacto")
      .select("*")
      .order("created_at", { ascending: false })

    setMasajistas(masajistasData || [])
    setPendientes(pendientesData || [])
    setMensajesContacto(mensajesData || [])
    setCargando(false)
  }

  const extraerRutaArchivo = (url) => {
    const partes = url.split("/documentos-verificacion/")
    return partes[1] ? decodeURIComponent(partes[1]) : null
  }

  const abrirDocumento = async (url, tipo) => {
    setCargandoDoc(url)
    const ruta = extraerRutaArchivo(url)

    if (!ruta) {
      alert("No se pudo procesar el enlace del archivo.")
      setCargandoDoc(null)
      return
    }

    const { data, error } = await supabase.storage
      .from("documentos-verificacion")
      .createSignedUrl(ruta, 300)

    setCargandoDoc(null)

    if (error) {
      alert("Error al abrir el archivo: " + error.message)
      return
    }

    window.open(data.signedUrl, "_blank")
  }

  const aprobarSolicitud = async (user_id) => {
    await supabase
      .from("perfiles")
      .update({ estado_verificacion: "aprobado" })
      .eq("user_id", user_id)
    cargarTodo()
  }

  const rechazarSolicitud = async (user_id) => {
    if (!confirm("¿Rechazar esta solicitud? La persona deberá volver a enviar sus documentos.")) return
    await supabase
      .from("perfiles")
      .update({ estado_verificacion: "rechazado" })
      .eq("user_id", user_id)
    cargarTodo()
  }

  const cambiarDisponibilidad = async (id, valorActual) => {
    await supabase
      .from("masajistas")
      .update({ disponible: !valorActual })
      .eq("id", id)
    cargarTodo()
  }

  const cambiarCategoria = async (id, nuevaCategoria) => {
    await supabase
      .from("masajistas")
      .update({ categoria: nuevaCategoria })
      .eq("id", id)
    cargarTodo()
  }

  const eliminarMasajista = async (id, nombre) => {
    if (!confirm(`¿Eliminar el perfil de ${nombre}? Esta acción no se puede deshacer.`)) return

    const { data, error } = await supabase
      .from("masajistas")
      .delete()
      .eq("id", id)
      .select()

    if (error) {
      alert("No se pudo eliminar: " + error.message)
    } else if (!data || data.length === 0) {
      alert("No se eliminó ningún perfil. Revisa los permisos en Supabase.")
    }

    cargarTodo()
  }

  const marcarLeido = async (mensajeId) => {
    await supabase.from("mensajes_contacto").update({ leido: true }).eq("id", mensajeId)
    cargarTodo()
  }

  const cerrarSesion = async () => {
    await supabase.auth.signOut()
    navigate("/login")
  }

  const masajistasFiltradas = masajistas.filter(m => {
    const coincideBusqueda = m.nombre?.toLowerCase().includes(busqueda.toLowerCase()) ||
                              m.comuna?.toLowerCase().includes(busqueda.toLowerCase())
    if (filtro === "en-linea") return coincideBusqueda && m.disponible
    if (filtro === "ocupadas") return coincideBusqueda && !m.disponible
    return coincideBusqueda
  })

  const stats = {
    total: masajistas.length,
    enLinea: masajistas.filter(m => m.disponible).length,
    ocupadas: masajistas.filter(m => !m.disponible).length,
    pendientes: pendientes.filter(p => p.estado_verificacion === "en_revision" || p.estado_verificacion === "pendiente").length,
  }

  const etiquetaEstado = (estado) => {
    if (estado === "pendiente") return { texto: "Sin enviar", clase: "estado-pendiente" }
    if (estado === "en_revision") return { texto: "En revisión", clase: "estado-revision" }
    if (estado === "rechazado") return { texto: "Rechazado", clase: "estado-rechazado" }
    return { texto: estado, clase: "" }
  }

  if (cargando) {
    return <div className="admin-loading">Cargando...</div>
  }

  return (
    <div className="admin-page">
      <nav className="admin-navbar">
        <div className="logo-lineas">
          <span className="linea-logo small" />
          <span className="logo-texto small">MASSO</span>
          <span className="linea-logo small" />
        </div>
        <div className="admin-nav-right">
          <span className="admin-badge-rol">Administrador</span>
          <span className="admin-nombre">{perfil?.nombre}</span>
          <button className="btn-salir" onClick={cerrarSesion}>Cerrar sesión</button>
        </div>
      </nav>

      <div className="admin-content">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <h1 className="admin-titulo">
            🛡️ <span className="gold italic">Administración</span> de la web
          </h1>

          <div className="admin-stats">
            <div className="stat-card">
              <span className="stat-numero">{stats.total}</span>
              <span className="stat-label">Total masajistas</span>
            </div>
            <div className="stat-card">
              <span className="stat-numero stat-verde">{stats.enLinea}</span>
              <span className="stat-label">En línea</span>
            </div>
            <div className="stat-card">
              <span className="stat-numero stat-gris">{stats.ocupadas}</span>
              <span className="stat-label">Ocupadas</span>
            </div>
            <div className="stat-card">
              <span className="stat-numero stat-amarillo">{stats.pendientes}</span>
              <span className="stat-label">Por verificar</span>
            </div>
          </div>
          <div className="admin-categorias">
            <h3 className="admin-categorias-titulo">Beneficios por categoría de ficha</h3>
            <div className="admin-categorias-grid">
              {ordenCategorias.map(cat => (
                <div key={cat} className={`admin-cat-card admin-cat-${cat}`}>
                  <span className="admin-cat-nombre">{infoCategorias[cat].nombre}</span>
                  <ul>
                    <li>📸 {infoCategorias[cat].fotos} fotos en la ficha</li>
                    <li>🎞️ {infoCategorias[cat].historias} historias (fotos o videos)</li>
                    <li>📍 {infoCategorias[cat].posicion}</li>
                  </ul>
                </div>
              ))}
            </div>
            <p className="admin-categorias-nota">
              Las historias duran 24 horas. Si bajas a una masajista de categoría, conserva lo que ya subió, pero no puede agregar más hasta quedar bajo el nuevo límite.
            </p>
          </div>
          <div className="admin-tabs-vista">
            <button
              className={vista === "verificaciones" ? "tab-vista-activo" : ""}
              onClick={() => setVista("verificaciones")}
            >
              🕵️ Solicitudes de verificación {pendientes.length > 0 && `(${pendientes.length})`}
            </button>
            <button
              className={vista === "masajistas" ? "tab-vista-activo" : ""}
              onClick={() => setVista("masajistas")}
            >
              📋 Fichas activas
            </button>
            <button
              className={vista === "mensajes" ? "tab-vista-activo" : ""}
              onClick={() => setVista("mensajes")}
            >
              💬 Mensajes {mensajesContacto.filter(m => !m.leido).length > 0 && `(${mensajesContacto.filter(m => !m.leido).length})`}
            </button>
                        <button
              className={vista === "estadisticas" ? "tab-vista-activo" : ""}
              onClick={() => setVista("estadisticas")}
            >
              📊 Estadísticas
            </button>
          </div>

          {vista === "verificaciones" && (
            <div>
              {pendientes.length === 0 ? (
                <p className="admin-vacio">No hay solicitudes de verificación pendientes.</p>
              ) : (
                <div className="verif-lista">
                  {pendientes.map((p) => {
                    const estado = etiquetaEstado(p.estado_verificacion)
                    return (
                      <div key={p.user_id} className="verif-item">
                        <div className="verif-item-info">
                          <div className="tabla-avatar">{iniciales(p.nombre || "?")}</div>
                          <div>
                            <p className="verif-item-nombre">{p.nombre}</p>
                            <p className="verif-item-tel">{p.telefono}</p>
                          </div>
                          <span className={`estado-pill ${estado.clase}`}>{estado.texto}</span>
                        </div>

                        <div className="verif-item-docs">
                          {p.documento_identidad ? (
                            <button
                              className="link-doc"
                              onClick={() => abrirDocumento(p.documento_identidad, "documento")}
                              disabled={cargandoDoc === p.documento_identidad}
                            >
                              {cargandoDoc === p.documento_identidad ? "Abriendo..." : "Ver documento"}
                            </button>
                          ) : (
                            <span className="link-doc-vacio">Sin documento</span>
                          )}
                          {p.video_local ? (
                            <button
                              className="link-doc"
                              onClick={() => abrirDocumento(p.video_local, "video")}
                              disabled={cargandoDoc === p.video_local}
                            >
                              {cargandoDoc === p.video_local ? "Abriendo..." : "Ver video"}
                            </button>
                          ) : (
                            <span className="link-doc-vacio">Sin video</span>
                          )}
                        </div>

                        {p.estado_verificacion === "en_revision" && (
                          <div className="verif-item-acciones">
                            <button className="btn-aprobar" onClick={() => aprobarSolicitud(p.user_id)}>
                              Aprobar
                            </button>
                            <button className="btn-rechazar" onClick={() => rechazarSolicitud(p.user_id)}>
                              Rechazar
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {vista === "masajistas" && (
            <div>
              <div className="admin-controles">
                <input
                  type="text"
                  className="admin-buscar"
                  placeholder="Buscar por nombre o comuna..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
                <div className="admin-filtros">
                  <button
                    className={filtro === "todas" ? "filtro-activo" : ""}
                    onClick={() => setFiltro("todas")}
                  >
                    Todas
                  </button>
                  <button
                    className={filtro === "en-linea" ? "filtro-activo" : ""}
                    onClick={() => setFiltro("en-linea")}
                  >
                    En línea
                  </button>
                  <button
                    className={filtro === "ocupadas" ? "filtro-activo" : ""}
                    onClick={() => setFiltro("ocupadas")}
                  >
                    Ocupadas
                  </button>
                </div>
              </div>

              {masajistasFiltradas.length === 0 ? (
                <p className="admin-vacio">No hay masajistas que coincidan con la búsqueda.</p>
              ) : (
                <div className="admin-tabla-wrapper">
                  <table className="admin-tabla">
                    <thead>
                      <tr>
                        <th></th>
                        <th>Nombre</th>
                        <th>Comuna</th>
                        <th>Servicio</th>
                        <th>Precio</th>
                        <th>Categoría</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {masajistasFiltradas.map((m) => (
                        <tr key={m.id}>
                          <td>
                            <div className="tabla-avatar">{iniciales(m.nombre)}</div>
                          </td>
                          <td>{m.nombre}</td>
                          <td>{m.comuna}</td>
                          <td className="tabla-servicio">{m.servicio}</td>
                          <td>$ {m.precio?.toLocaleString("es-CL")}</td>
                          <td>
                            <select
                              className="select-categoria"
                              value={m.categoria || "basica"}
                              onChange={(e) => cambiarCategoria(m.id, e.target.value)}
                            >
                              <option value="basica">Esencial</option>
                              <option value="premium">⭐ Selecta</option>
                              <option value="super-premium">✨ Exclusiva</option>
                              <option value="vip">👑 Élite</option>
                            </select>
                          </td>
                          <td>
                            <button
                              className={`estado-toggle ${m.disponible ? "estado-on" : "estado-off"}`}
                              onClick={() => cambiarDisponibilidad(m.id, m.disponible)}
                            >
                              {m.disponible ? "● En línea" : "● Ocupada"}
                            </button>
                          </td>
                          <td>
                            <button
                              className="btn-eliminar"
                              onClick={() => eliminarMasajista(m.id, m.nombre)}
                            >
                              Eliminar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {vista === "estadisticas" && (
            <div>
              <div className="admin-filtros stats-periodo">
                {[7, 30, 90].map(d => (
                  <button
                    key={d}
                    className={diasStats === d ? "filtro-activo" : ""}
                    onClick={() => setDiasStats(d)}
                  >
                    Últimos {d} días
                  </button>
                ))}
              </div>

              <div className="admin-stats">
                <div className="stat-card">
                  <span className="stat-numero">{estadisticasTodas.reduce((s, f) => s + Number(f.visitas), 0)}</span>
                  <span className="stat-label">Visitas a fichas</span>
                </div>
                <div className="stat-card">
                  <span className="stat-numero stat-verde">{estadisticasTodas.reduce((s, f) => s + Number(f.whatsapp), 0)}</span>
                  <span className="stat-label">Contactos WhatsApp</span>
                </div>
                <div className="stat-card">
                  <span className="stat-numero stat-amarillo">{estadisticasTodas.reduce((s, f) => s + Number(f.historias), 0)}</span>
                  <span className="stat-label">Vistas de historias</span>
                </div>
                <div className="stat-card">
                  <span className="stat-numero">{estadisticasTodas.reduce((s, f) => s + Number(f.favoritos), 0)}</span>
                  <span className="stat-label">Favoritos</span>
                </div>
              </div>

              {estadisticasTodas.length === 0 ? (
                <p className="admin-vacio">Aún no hay datos para este período.</p>
              ) : (
                <div className="admin-tabla-wrapper">
                  <table className="admin-tabla">
                    <thead>
                      <tr>
                        <th>Ficha</th>
                        <th>Categoría</th>
                        <th>Visitas</th>
                        <th>WhatsApp</th>
                        <th>% contacto</th>
                        <th>Historias</th>
                        <th>Favoritos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {estadisticasTodas.map((f) => (
                        <tr key={f.masajista_id}>
                          <td>{f.nombre}</td>
                          <td>{infoCategorias[f.categoria || "basica"]?.nombre}</td>
                          <td>{f.visitas}</td>
                          <td>{f.whatsapp}</td>
                          <td>{Number(f.visitas) > 0 ? `${Math.round((Number(f.whatsapp) / Number(f.visitas)) * 100)}%` : "—"}</td>
                          <td>{f.historias}</td>
                          <td>{f.favoritos}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {vista === "mensajes" && (
            <div>
              {mensajesContacto.length === 0 ? (
                <p className="admin-vacio">No hay mensajes de contacto.</p>
              ) : (
                <div className="verif-lista">
                  {mensajesContacto.map((m) => (
                    <div key={m.id} className={`verif-item ${!m.leido ? "mensaje-no-leido" : ""}`}>
                      <div className="verif-item-info">
                        <div className="tabla-avatar">{iniciales(m.nombre || "?")}</div>
                        <div>
                          <p className="verif-item-nombre">{m.nombre}</p>
                          <p className="verif-item-tel">{m.correo}</p>
                        </div>
                        {!m.leido && <span className="estado-pill estado-revision">Nuevo</span>}
                      </div>
                      <p className="mensaje-contacto-texto">{m.mensaje}</p>
                      {!m.leido && (
                        <div className="verif-item-acciones">
                          <button className="btn-aprobar" onClick={() => marcarLeido(m.id)}>
                            Marcar como leído
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </div>
  )
}

export default PanelAdmin
