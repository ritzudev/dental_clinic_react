import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileText,
  History,
  Loader2,
  Search,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react';

interface Paciente {
  id: number;
  nombres: string;
  apellidos: string;
  dni: string;
  telefono: string | null;
  sexo: string | null;
}

interface HistoriaClinica {
  id: number;
  paciente_id: number;
  medico_id: number;
  cita_id: number | null;
  motivo_consulta: string | null;
  diagnostico: string | null;
  tratamiento_realizado: string | null;
  observaciones: string | null;
  created_at: string | null;
  citas?: {
    fecha: string | null;
    especialidad: string | null;
  } | null;
  medicos?: {
    nombres: string | null;
    apellidos: string | null;
  } | null;
}

interface GrupoHistorias {
  anio: string;
  historias: HistoriaClinica[];
}

const obtenerFechaHistoria = (historia: HistoriaClinica) =>
  historia.citas?.fecha || historia.created_at || null;

// Las fechas YYYY-MM-DD se interpretan en hora local para evitar desfases UTC.
const obtenerTimestamp = (valor?: string | null) => {
  if (!valor) return 0;

  const partes = valor.slice(0, 10).split('-').map(Number);
  if (partes.length === 3 && partes.every(Number.isFinite)) {
    const [anio, mes, dia] = partes;
    if (anio && mes && dia) {
      return new Date(anio, mes - 1, dia).getTime();
    }
  }

  const timestamp = new Date(valor).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const formatearFecha = (valor?: string | null) => {
  if (!valor) return 'Fecha no disponible';

  const partes = valor.slice(0, 10).split('-').map(Number);
  if (partes.length === 3 && partes.every(Number.isFinite)) {
    const [anio, mes, dia] = partes;
    if (anio && mes && dia) {
      return new Date(anio, mes - 1, dia).toLocaleDateString('es-PE', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
    }
  }

  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime())
    ? 'Fecha no disponible'
    : fecha.toLocaleDateString('es-PE');
};

const formatearDia = (valor?: string | null) => {
  if (!valor) return '--';
  const partes = valor.slice(0, 10).split('-').map(Number);
  if (partes.length !== 3 || partes.some((parte) => !Number.isFinite(parte))) return '--';
  return String(partes[2]).padStart(2, '0');
};

const formatearMes = (valor?: string | null) => {
  if (!valor) return '';
  const partes = valor.slice(0, 10).split('-').map(Number);
  if (partes.length !== 3 || partes.some((parte) => !Number.isFinite(parte))) return '';
  const [anio, mes, dia] = partes;
  if (!anio || !mes || !dia) return '';
  return new Date(anio, mes - 1, dia)
    .toLocaleDateString('es-PE', { month: 'short' })
    .replace('.', '')
    .toUpperCase();
};

const obtenerAnio = (historia: HistoriaClinica) => {
  const fecha = obtenerFechaHistoria(historia);
  return fecha ? fecha.slice(0, 4) : '';
};

const obtenerNombreMedico = (historia: HistoriaClinica) => {
  const nombre = [historia.medicos?.nombres, historia.medicos?.apellidos]
    .filter(Boolean)
    .join(' ');
  return nombre || 'Médico no especificado';
};

const obtenerIniciales = (paciente: Paciente) =>
  `${paciente.nombres?.charAt(0) || ''}${paciente.apellidos?.charAt(0) || ''}`.toUpperCase();

export const HistoriaClinicaPanel = () => {
  const [busqueda, setBusqueda] = useState('');
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [loadingPacientes, setLoadingPacientes] = useState(false);
  const [errorPacientes, setErrorPacientes] = useState('');

  const [pacienteSeleccionado, setPacienteSeleccionado] = useState<Paciente | null>(null);
  const [historial, setHistorial] = useState<HistoriaClinica[]>([]);
  const [loadingHistorial, setLoadingHistorial] = useState(false);
  const [errorHistorial, setErrorHistorial] = useState('');
  const [historiaSeleccionada, setHistoriaSeleccionada] = useState<HistoriaClinica | null>(null);

  const [filtroTexto, setFiltroTexto] = useState('');
  const [filtroEspecialidad, setFiltroEspecialidad] = useState('todas');
  const [filtroAnio, setFiltroAnio] = useState('todos');
  const [ordenFecha, setOrdenFecha] = useState('desc');

  const buscarPacientes = async () => {
    setLoadingPacientes(true);
    setErrorPacientes('');

    try {
      let consulta = supabase
        .from('pacientes')
        .select('id, nombres, apellidos, dni, telefono, sexo')
        .order('apellidos', { ascending: true })
        .limit(10);

      const termino = busqueda.trim();
      if (termino) {
        consulta = consulta.or(
          `nombres.ilike.%${termino}%,apellidos.ilike.%${termino}%,dni.ilike.%${termino}%`
        );
      }

      const { data, error } = await consulta;
      if (error) throw error;
      setPacientes((data || []) as Paciente[]);
    } catch (error) {
      console.error('Error al buscar pacientes:', error);
      setPacientes([]);
      setErrorPacientes('No se pudo completar la búsqueda. Inténtalo nuevamente.');
    } finally {
      setLoadingPacientes(false);
    }
  };

  const cargarHistorial = async (paciente: Paciente) => {
    setPacienteSeleccionado(paciente);
    setHistorial([]);
    setErrorHistorial('');
    setHistoriaSeleccionada(null);
    setFiltroTexto('');
    setFiltroEspecialidad('todas');
    setFiltroAnio('todos');
    setOrdenFecha('desc');
    setLoadingHistorial(true);

    try {
      const { data, error } = await supabase
        .from('historias_clinicas')
        .select(`
          *,
          citas (
            fecha,
            especialidad
          ),
          medicos (
            nombres,
            apellidos
          )
        `)
        .eq('paciente_id', paciente.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setHistorial((data || []) as HistoriaClinica[]);
    } catch (error) {
      console.error('Error al cargar el historial clínico:', error);
      setErrorHistorial('No se pudo cargar el historial clínico de este paciente.');
    } finally {
      setLoadingHistorial(false);
    }
  };

  useEffect(() => {
    void buscarPacientes();
    // La búsqueda inicial carga los primeros pacientes disponibles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const especialidades = useMemo(
    () =>
      Array.from(
        new Set(
          historial
            .map((historia) => historia.citas?.especialidad)
            .filter((especialidad): especialidad is string => Boolean(especialidad))
        )
      ).sort((a, b) => a.localeCompare(b, 'es')),
    [historial]
  );

  const anios = useMemo(
    () =>
      Array.from(new Set(historial.map(obtenerAnio).filter(Boolean))).sort((a, b) =>
        b.localeCompare(a)
      ),
    [historial]
  );

  const historialFiltrado = useMemo(() => {
    const texto = filtroTexto.trim().toLocaleLowerCase('es');

    return historial.filter((historia) => {
      const contenido = [
        historia.motivo_consulta,
        historia.diagnostico,
        historia.tratamiento_realizado,
        historia.observaciones,
        obtenerNombreMedico(historia),
        historia.citas?.especialidad,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('es');

      const coincideTexto = !texto || contenido.includes(texto);
      const coincideEspecialidad =
        filtroEspecialidad === 'todas' || historia.citas?.especialidad === filtroEspecialidad;
      const coincideAnio = filtroAnio === 'todos' || obtenerAnio(historia) === filtroAnio;

      return coincideTexto && coincideEspecialidad && coincideAnio;
    });
  }, [historial, filtroTexto, filtroEspecialidad, filtroAnio]);

  const historialOrdenado = useMemo(
    () =>
      [...historialFiltrado].sort((a, b) => {
        const diferencia =
          obtenerTimestamp(obtenerFechaHistoria(a)) - obtenerTimestamp(obtenerFechaHistoria(b));
        return ordenFecha === 'desc' ? -diferencia : diferencia;
      }),
    [historialFiltrado, ordenFecha]
  );

  // Agrupa los resultados visibles por año sin combinar ni descartar historias.
  const gruposPorAnio = useMemo<GrupoHistorias[]>(() => {
    const grupos = new Map<string, HistoriaClinica[]>();

    historialOrdenado.forEach((historia) => {
      const anio = obtenerAnio(historia) || 'Sin fecha';
      const existentes = grupos.get(anio);
      if (existentes) {
        existentes.push(historia);
      } else {
        grupos.set(anio, [historia]);
      }
    });

    return Array.from(grupos.entries()).map(([anio, historias]) => ({ anio, historias }));
  }, [historialOrdenado]);

  const totalEspecialidades = useMemo(
    () => new Set(historial.map((historia) => historia.citas?.especialidad).filter(Boolean)).size,
    [historial]
  );

  const totalMedicos = useMemo(
    () => new Set(historial.map(obtenerNombreMedico)).size,
    [historial]
  );

  const ultimaConsulta = useMemo(
    () =>
      [...historial].sort(
        (a, b) =>
          obtenerTimestamp(obtenerFechaHistoria(b)) - obtenerTimestamp(obtenerFechaHistoria(a))
      )[0],
    [historial]
  );

  const limpiarFiltros = () => {
    setFiltroTexto('');
    setFiltroEspecialidad('todas');
    setFiltroAnio('todos');
    setOrdenFecha('desc');
  };

  return (
    <div className="min-h-full w-full bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 p-4 md:p-6 xl:p-7">
      <div className="max-w-[1600px] mx-auto space-y-6">
        {/* ENCABEZADO DEL MÓDULO */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shadow-sm">
              <History className="w-6 h-6 text-cyan-600 dark:text-cyan-400" />
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-cyan-600 dark:text-cyan-400">
                Expediente odontológico
              </p>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Historia Clínica
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Consulta los antecedentes y la evolución clínica de cada paciente.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 self-start sm:self-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 shadow-sm">
            <Activity className="w-4 h-4 text-emerald-500" />
            Registro clínico
          </div>
        </div>

        {/* DISTRIBUCIÓN PRINCIPAL */}
        <div className="grid grid-cols-1 xl:grid-cols-[310px_minmax(0,1fr)] gap-5 items-start">
          {/* PANEL DE BÚSQUEDA DE PACIENTES */}
          <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden xl:sticky xl:top-5">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5 mb-1">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/10 flex items-center justify-center">
                  <UserRound className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Buscar paciente
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Busca por nombre, apellido o DNI para abrir su expediente.
              </p>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void buscarPacientes();
                }}
                className="space-y-2"
              >
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(event) => setBusqueda(event.target.value)}
                    placeholder="Nombre o DNI..."
                    className="w-full h-11 pl-10 pr-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loadingPacientes}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-extrabold transition disabled:opacity-60"
                >
                  {loadingPacientes ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  Buscar pacientes
                </button>
              </form>
            </div>

            <div className="px-5 py-3 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                Resultados
              </span>
              <span className="text-xs font-extrabold text-cyan-600 dark:text-cyan-400">
                {pacientes.length}
              </span>
            </div>

            <div className="max-h-[560px] xl:max-h-[calc(100vh-360px)] overflow-y-auto p-2.5">
              {loadingPacientes ? (
                <div className="py-10 flex flex-col items-center gap-3 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
                  <p className="text-xs">Buscando pacientes...</p>
                </div>
              ) : errorPacientes ? (
                <div className="p-4 text-center">
                  <p className="text-xs text-rose-500">{errorPacientes}</p>
                  <button
                    type="button"
                    onClick={() => void buscarPacientes()}
                    className="mt-3 text-xs font-bold text-cyan-600 hover:text-cyan-700"
                  >
                    Intentar nuevamente
                  </button>
                </div>
              ) : pacientes.length === 0 ? (
                <div className="py-10 px-4 text-center">
                  <div className="w-11 h-11 mx-auto mb-3 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    <UserRound className="w-5 h-5 text-slate-400" />
                  </div>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    No se encontraron pacientes
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Prueba con otro nombre o número de DNI.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {pacientes.map((paciente) => {
                    const seleccionado = pacienteSeleccionado?.id === paciente.id;
                    return (
                      <button
                        key={paciente.id}
                        type="button"
                        onClick={() => void cargarHistorial(paciente)}
                        className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer ${
                          seleccionado
                            ? 'border-cyan-300 dark:border-cyan-500/40 bg-cyan-50 dark:bg-cyan-500/10 shadow-sm'
                            : 'border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center text-xs font-extrabold ${
                              seleccionado
                                ? 'bg-cyan-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {obtenerIniciales(paciente)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-sm font-extrabold truncate ${
                                seleccionado
                                  ? 'text-cyan-700 dark:text-cyan-300'
                                  : 'text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {paciente.nombres} {paciente.apellidos}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              DNI: {paciente.dni || '--'}
                            </p>
                            {paciente.telefono && (
                              <p className="text-[10px] text-slate-400 mt-0.5">{paciente.telefono}</p>
                            )}
                          </div>
                          <ChevronRight
                            className={`w-4 h-4 shrink-0 ${
                              seleccionado ? 'text-cyan-600' : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/30">
              <p className="text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
                Se muestran hasta 10 resultados por búsqueda.
              </p>
            </div>
          </aside>

          {/* EXPEDIENTE DEL PACIENTE */}
          <main className="min-w-0">
            {!pacienteSeleccionado ? (
              <div className="min-h-[560px] rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center p-8">
                <div className="max-w-md text-center">
                  <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                    <FileText className="w-7 h-7 text-cyan-600 dark:text-cyan-400" />
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                    Selecciona un paciente
                  </h2>
                  <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400 mt-2">
                    El expediente clínico mostrará sus datos y las atenciones odontológicas
                    registradas, ordenadas cronológicamente.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* CABECERA DEL EXPEDIENTE */}
                <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 via-teal-400 to-emerald-400" />
                  <div className="p-5 md:p-6">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                          <span className="text-lg md:text-xl font-black text-cyan-700 dark:text-cyan-300">
                            {obtenerIniciales(pacienteSeleccionado)}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-cyan-600 dark:text-cyan-400">
                            Expediente del paciente
                          </p>
                          <h2 className="text-xl md:text-2xl font-extrabold text-slate-900 dark:text-white truncate mt-1">
                            {pacienteSeleccionado.nombres} {pacienteSeleccionado.apellidos}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            DNI {pacienteSeleccionado.dni || '--'}
                            <span className="mx-2 text-slate-300 dark:text-slate-700">•</span>
                            {pacienteSeleccionado.sexo || 'Sexo no especificado'}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-500/20 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Expediente consultable
                        </span>
                        {pacienteSeleccionado.telefono && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            {pacienteSeleccionado.telefono}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* INDICADORES DEL HISTORIAL COMPLETO */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                          <ClipboardList className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                          <span className="text-[11px] font-semibold">Registros clínicos</span>
                        </div>
                        <p className="text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                          {historial.length}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                          <Stethoscope className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-[11px] font-semibold">Especialidades</span>
                        </div>
                        <p className="text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                          {totalEspecialidades}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                          <CalendarDays className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <span className="text-[11px] font-semibold">Última atención</span>
                        </div>
                        <p className="text-sm md:text-base font-extrabold text-slate-900 dark:text-white mt-2">
                          {ultimaConsulta
                            ? formatearFecha(obtenerFechaHistoria(ultimaConsulta))
                            : '--'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                          <UserRound className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                          <span className="text-[11px] font-semibold">Médicos registrados</span>
                        </div>
                        <p className="text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                          {totalMedicos}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* HISTORIAL CRONOLÓGICO Y FILTROS */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                  <div className="p-5 md:p-6 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 flex items-center justify-center">
                            <History className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                          </div>
                          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                            Evolución clínica
                          </h3>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                          Atenciones registradas para este paciente, organizadas por año y fecha.
                        </p>
                      </div>
                      <span className="inline-flex items-center self-start rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {historialOrdenado.length} de {historial.length} registros
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[minmax(200px,1.5fr)_minmax(150px,1fr)_minmax(120px,.8fr)_minmax(160px,1fr)] gap-2.5 mt-5">
                      <div className="relative">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          value={filtroTexto}
                          onChange={(event) => setFiltroTexto(event.target.value)}
                          placeholder="Buscar en diagnósticos, notas..."
                          className="w-full h-10 pl-10 pr-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-white placeholder:text-slate-400 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10"
                        />
                      </div>
                      <select
                        value={filtroEspecialidad}
                        onChange={(event) => setFiltroEspecialidad(event.target.value)}
                        className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:border-cyan-500"
                      >
                        <option value="todas">Todas las especialidades</option>
                        {especialidades.map((especialidad) => (
                          <option key={especialidad} value={especialidad}>
                            {especialidad}
                          </option>
                        ))}
                      </select>
                      <select
                        value={filtroAnio}
                        onChange={(event) => setFiltroAnio(event.target.value)}
                        className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:border-cyan-500"
                      >
                        <option value="todos">Todos los años</option>
                        {anios.map((anio) => (
                          <option key={anio} value={anio}>
                            {anio}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <select
                          value={ordenFecha}
                          onChange={(event) => setOrdenFecha(event.target.value)}
                          className="h-10 min-w-0 flex-1 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:border-cyan-500"
                        >
                          <option value="desc">Más recientes</option>
                          <option value="asc">Más antiguas</option>
                        </select>
                        <button
                          type="button"
                          onClick={limpiarFiltros}
                          title="Limpiar filtros"
                          className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-cyan-600 hover:border-cyan-300 transition flex items-center justify-center"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 md:p-6">
                    {loadingHistorial ? (
                      <div className="py-16 flex flex-col items-center gap-3">
                        <Loader2 className="w-7 h-7 animate-spin text-cyan-500" />
                        <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                          Cargando atenciones clínicas...
                        </p>
                      </div>
                    ) : errorHistorial ? (
                      <div className="py-14 text-center">
                        <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
                          {errorHistorial}
                        </p>
                        <button
                          type="button"
                          onClick={() => void cargarHistorial(pacienteSeleccionado)}
                          className="mt-3 text-xs font-bold text-cyan-600 hover:text-cyan-700"
                        >
                          Volver a intentar
                        </button>
                      </div>
                    ) : historial.length === 0 ? (
                      <div className="py-14 text-center">
                        <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                          <ClipboardList className="w-6 h-6 text-slate-400" />
                        </div>
                        <p className="font-extrabold text-slate-800 dark:text-slate-200">
                          Aún no hay atenciones registradas
                        </p>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                          Cuando se registren consultas, aparecerán aquí en orden cronológico.
                        </p>
                      </div>
                    ) : historialOrdenado.length === 0 ? (
                      <div className="py-14 text-center">
                        <Search className="w-6 h-6 mx-auto text-slate-400 mb-3" />
                        <p className="font-bold text-slate-700 dark:text-slate-200">
                          No hay coincidencias
                        </p>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                          Modifica los filtros para ver otros registros clínicos.
                        </p>
                        <button
                          type="button"
                          onClick={limpiarFiltros}
                          className="mt-3 text-xs font-bold text-cyan-600 hover:text-cyan-700"
                        >
                          Limpiar filtros
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-7">
                        {gruposPorAnio.map((grupo) => (
                          <section key={grupo.anio} className="relative">
                            {/* ENCABEZADO DEL AÑO */}
                            <div className="flex items-center gap-3 mb-4">
                              <div className="inline-flex items-center gap-2 rounded-xl bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-100 dark:border-cyan-500/20 px-3.5 py-2">
                                <CalendarDays className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                                <h4 className="text-sm font-black tracking-tight text-cyan-800 dark:text-cyan-200">
                                  {grupo.anio === 'Sin fecha' ? 'Fecha no disponible' : grupo.anio}
                                </h4>
                              </div>
                              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                                {grupo.historias.length}{' '}
                                {grupo.historias.length === 1 ? 'registro clínico' : 'registros clínicos'}
                              </span>
                              <div className="flex-1 h-px bg-slate-100 dark:bg-slate-800" />
                            </div>

                            {/* REGISTROS DEL AÑO */}
                            <div className="relative space-y-4 before:absolute before:left-[15px] before:top-4 before:bottom-5 before:w-px before:bg-slate-200 dark:before:bg-slate-700">
                              {grupo.historias.map((historia) => {
                                const fecha = obtenerFechaHistoria(historia);
                                const medico = obtenerNombreMedico(historia);

                                return (
                                  <article key={historia.id} className="relative pl-10 md:pl-11">
                                    <div className="absolute left-[8px] top-5 w-[15px] h-[15px] rounded-full border-[3px] border-cyan-500 bg-white dark:bg-slate-900 shadow-sm z-10" />
                                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-cyan-200 dark:hover:border-cyan-500/30 hover:shadow-md transition-all overflow-hidden">
                                      <div className="p-4 md:p-5">
                                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                                          <div className="flex items-start gap-3 min-w-0">
                                            <div className="w-12 h-12 shrink-0 rounded-xl bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-100 dark:border-cyan-500/20 flex flex-col items-center justify-center">
                                              <span className="text-lg leading-none font-black text-cyan-700 dark:text-cyan-300">
                                                {formatearDia(fecha)}
                                              </span>
                                              <span className="text-[9px] font-extrabold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 mt-1">
                                                {formatearMes(fecha)}
                                              </span>
                                            </div>
                                            <div className="min-w-0">
                                              <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                                                  {formatearFecha(fecha)}
                                                </span>
                                                <span className="inline-flex rounded-full bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-100 dark:border-cyan-500/20 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
                                                  {historia.citas?.especialidad || 'Consulta odontológica'}
                                                </span>
                                              </div>
                                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex items-center gap-1.5">
                                                <Stethoscope className="w-3.5 h-3.5 shrink-0" />
                                                {medico}
                                              </p>
                                            </div>
                                          </div>
                                          <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                            Registro #{historia.id}
                                          </span>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
                                          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3">
                                            <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-slate-400 mb-1.5">
                                              Motivo de consulta
                                            </p>
                                            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 line-clamp-2">
                                              {historia.motivo_consulta || 'Sin información registrada.'}
                                            </p>
                                          </div>
                                          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3">
                                            <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-slate-400 mb-1.5">
                                              Diagnóstico
                                            </p>
                                            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 line-clamp-2">
                                              {historia.diagnostico || 'Sin información registrada.'}
                                            </p>
                                          </div>
                                          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3">
                                            <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-slate-400 mb-1.5">
                                              Tratamiento realizado
                                            </p>
                                            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 line-clamp-2">
                                              {historia.tratamiento_realizado || 'Sin información registrada.'}
                                            </p>
                                          </div>
                                          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3">
                                            <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-slate-400 mb-1.5">
                                              Observaciones
                                            </p>
                                            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 line-clamp-2">
                                              {historia.observaciones || 'Sin observaciones.'}
                                            </p>
                                          </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                                          <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                            Registro clínico individual
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => setHistoriaSeleccionada(historia)}
                                            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-extrabold text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-500/10 hover:bg-cyan-100 dark:hover:bg-cyan-500/20 transition"
                                          >
                                            Ver detalle completo
                                            <ChevronRight className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          </section>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* MODAL DE DETALLE CLÍNICO */}
      {historiaSeleccionada && pacienteSeleccionado && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-5">
          <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-5 md:px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                </div>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-cyan-600 dark:text-cyan-400">
                    Detalle de atención
                  </p>
                  <h2 className="text-lg md:text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                    Historia Clínica #{historiaSeleccionada.id}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {pacienteSeleccionado.nombres} {pacienteSeleccionado.apellidos}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoriaSeleccionada(null)}
                aria-label="Cerrar detalle"
                className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 md:p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[9px] uppercase tracking-wider font-extrabold text-slate-400">
                    Fecha de atención
                  </p>
                  <p className="text-xs font-bold text-slate-800 dark:text-white mt-1.5">
                    {formatearFecha(obtenerFechaHistoria(historiaSeleccionada))}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[9px] uppercase tracking-wider font-extrabold text-slate-400">
                    Especialidad
                  </p>
                  <p className="text-xs font-bold text-slate-800 dark:text-white mt-1.5">
                    {historiaSeleccionada.citas?.especialidad || 'No especificada'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[9px] uppercase tracking-wider font-extrabold text-slate-400">
                    Médico responsable
                  </p>
                  <p className="text-xs font-bold text-slate-800 dark:text-white mt-1.5">
                    {obtenerNombreMedico(historiaSeleccionada)}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-[10px] uppercase tracking-wider font-extrabold text-cyan-700 dark:text-cyan-400 mb-2">
                    Motivo de consulta
                  </p>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                    {historiaSeleccionada.motivo_consulta || 'Sin información registrada.'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-[10px] uppercase tracking-wider font-extrabold text-violet-700 dark:text-violet-400 mb-2">
                    Diagnóstico
                  </p>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                    {historiaSeleccionada.diagnostico || 'Sin información registrada.'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-[10px] uppercase tracking-wider font-extrabold text-emerald-700 dark:text-emerald-400 mb-2">
                    Tratamiento realizado
                  </p>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                    {historiaSeleccionada.tratamiento_realizado || 'Sin información registrada.'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-[10px] uppercase tracking-wider font-extrabold text-amber-700 dark:text-amber-400 mb-2">
                    Observaciones
                  </p>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                    {historiaSeleccionada.observaciones || 'Sin observaciones registradas.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end px-5 md:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/30">
              <button
                type="button"
                onClick={() => setHistoriaSeleccionada(null)}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-sm font-bold text-white transition"
              >
                Cerrar detalle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
