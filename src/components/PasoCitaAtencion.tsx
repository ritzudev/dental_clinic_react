
import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  CalendarDays,
  Clock3,
  UserRound,
  Stethoscope,
  Plus,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ClipboardList,
  X,
} from 'lucide-react';

// =====================================================
// TIPOS
// =====================================================

interface MedicoAtencion {
  id: number;
  nombres: string;
  apellidos: string;
  especialidades?: string[] | null;
  estado?: string | null;
}

export interface CitaAtencion {
  id: number;
  paciente_id: number;
  medico_id: number;
  especialidad: string;
  fecha: string;
  hora: string;
  motivo_consulta: string;
  descripcion?: string | null;
  estado: string;
  plan_consulta_id?: number | null;
  medicos?: {
    id: number;
    nombres: string;
    apellidos: string;
  }[] | null;
}

interface Props {
  pacienteId: number;
  userRole: string;
  medicoId: number | null;
  citaSeleccionadaId: number | null;
  onSeleccionarCita: (cita: CitaAtencion | null) => void;
}

interface FormularioCita {
  medico_id: string;
  especialidad: string;
  fecha: string;
  hora: string;
  motivo_consulta: string;
  descripcion: string;
}

// =====================================================
// UTILIDADES
// =====================================================

const obtenerFechaLocal = () => {
  const fecha = new Date();

  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');

  return `${anio}-${mes}-${dia}`;
};

const formatearFecha = (fecha: string) => {
  if (!fecha) return 'Sin fecha';

  const [anio, mes, dia] = fecha.split('-');

  if (!anio || !mes || !dia) return fecha;

  return new Date(
    Number(anio),
    Number(mes) - 1,
    Number(dia)
  ).toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

const formatearHora = (hora: string) => hora?.slice(0, 5) || '—';

const obtenerNombreEstado = (estado: string) => {
  const estados: Record<string, string> = {
    pendiente: 'Pendiente',
    confirmada: 'Confirmada',
    atendida: 'Atendida',
  };

  return estados[estado] || estado;
};

const obtenerClaseEstado = (estado: string) => {
  if (estado === 'confirmada') {
    return 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300';
  }

  if (estado === 'atendida') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300';
  }

  return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300';
};

// =====================================================
// COMPONENTE
// =====================================================

const PasoCitaAtencion: React.FC<Props> = ({
  pacienteId,
  userRole,
  medicoId,
  citaSeleccionadaId,
  onSeleccionarCita,
}) => {
  const [citas, setCitas] = useState<CitaAtencion[]>([]);
  const [medicos, setMedicos] = useState<MedicoAtencion[]>([]);

  const [cargandoCitas, setCargandoCitas] = useState(true);
  const [cargandoMedicos, setCargandoMedicos] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [mostrarFormulario, setMostrarFormulario] = useState(false);

  const [error, setError] = useState('');
  const [mensajeExito, setMensajeExito] = useState('');

  const [formulario, setFormulario] = useState<FormularioCita>({
    medico_id: '',
    especialidad: '',
    fecha: obtenerFechaLocal(),
    hora: '09:00',
    motivo_consulta: '',
    descripcion: '',
  });

  // =====================================================
  // CARGAR MÉDICOS
  // =====================================================

  useEffect(() => {
    let activo = true;

    const cargarMedicos = async () => {
      try {
        setCargandoMedicos(true);

        let consulta = supabase
          .from('medicos')
          .select('id, nombres, apellidos, especialidades, estado')
          .order('id', { ascending: true });

        // El médico solamente puede programar para sí mismo.
        if (userRole === 'medico') {
          if (!medicoId) {
            throw new Error(
              'No se encontró el identificador del médico.'
            );
          }

          consulta = consulta.eq('id', medicoId);
        }

        const { data, error } = await consulta;

        if (error) throw error;

        const lista = (data ?? []) as MedicoAtencion[];

        // No ofrecer médicos expresamente inactivos.
        const activos = lista.filter(
          (medico) =>
            !medico.estado ||
            medico.estado.toLowerCase() === 'activo'
        );

        if (activo) {
          setMedicos(activos);

          if (userRole === 'medico' && medicoId) {
            const propio = activos.find(
              (medico) => medico.id === medicoId
            );

            if (propio) {
              setFormulario((actual) => ({
                ...actual,
                medico_id: String(propio.id),
                especialidad:
                  propio.especialidades?.[0] || '',
              }));
            }
          }
        }
      } catch (err) {
        console.error('Error al cargar médicos:', err);

        if (activo) {
          setError(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar el listado de médicos.'
          );
        }
      } finally {
        if (activo) setCargandoMedicos(false);
      }
    };

    void cargarMedicos();

    return () => {
      activo = false;
    };
  }, [userRole, medicoId]);

  // =====================================================
  // CARGAR CITAS DEL PACIENTE
  // =====================================================

  useEffect(() => {
    let activo = true;

    const cargarCitas = async () => {
      if (!pacienteId) {
        setCitas([]);
        setCargandoCitas(false);
        return;
      }

      if (userRole === 'medico' && !medicoId) {
        setCitas([]);
        return;
      }

      try {
        setCargandoCitas(true);
        setError('');

        let consulta = supabase
          .from('citas')
          .select(`
            id,
            paciente_id,
            medico_id,
            especialidad,
            fecha,
            hora,
            motivo_consulta,
            descripcion,
            estado,
            plan_consulta_id,
            medicos (
              id,
              nombres,
              apellidos
            )
          `)
          .eq('paciente_id', pacienteId)
          .neq('estado', 'cancelada')
          .order('fecha', { ascending: false })
          .order('hora', { ascending: false });

        if (userRole === 'medico' && medicoId) {
          consulta = consulta.eq('medico_id', medicoId);
        }

        const { data, error } = await consulta;

        if (error) throw error;

        if (activo) {
          setCitas((data ?? []) as CitaAtencion[]);
        }
      } catch (err) {
        console.error('Error al cargar citas:', err);

        if (activo) {
          setCitas([]);
          setError(
            'No se pudieron consultar las citas del paciente.'
          );
        }
      } finally {
        if (activo) setCargandoCitas(false);
      }
    };

    void cargarCitas();

    return () => {
      activo = false;
    };
  }, [pacienteId, userRole, medicoId]);

  // =====================================================
  // MÉDICO SELECCIONADO
  // =====================================================

  const medicoSeleccionado = medicos.find(
    (medico) => medico.id === Number(formulario.medico_id)
  );

  const especialidades =
    medicoSeleccionado?.especialidades ?? [];

  // =====================================================
  // ACTUALIZAR FORMULARIO
  // =====================================================

  const actualizarCampo = (
    campo: keyof FormularioCita,
    valor: string
  ) => {
    setFormulario((actual) => ({
      ...actual,
      [campo]: valor,
    }));
  };

  const seleccionarMedico = (valor: string) => {
    const medico = medicos.find(
      (item) => item.id === Number(valor)
    );

    setFormulario((actual) => ({
      ...actual,
      medico_id: valor,
      especialidad: medico?.especialidades?.[0] || '',
    }));
  };

  // =====================================================
  // SELECCIONAR CITA EXISTENTE
  // =====================================================

  const seleccionarCita = (cita: CitaAtencion) => {
    onSeleccionarCita(cita);
    setMostrarFormulario(false);
    setError('');
    setMensajeExito('');
  };

  // =====================================================
  // PROGRAMAR NUEVA CITA
  // =====================================================

  const guardarNuevaCita = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!pacienteId) {
      setError('Primero debes seleccionar un paciente.');
      return;
    }

    const idMedico = Number(formulario.medico_id);

    if (!idMedico || !formulario.fecha || !formulario.hora) {
      setError(
        'Selecciona un médico, una fecha y una hora.'
      );
      return;
    }

    if (!formulario.especialidad.trim()) {
      setError('Debes indicar la especialidad de la cita.');
      return;
    }

    if (!formulario.motivo_consulta.trim()) {
      setError('El motivo de consulta es obligatorio.');
      return;
    }

    try {
      setGuardando(true);
      setError('');
      setMensajeExito('');

      // -------------------------------------------------
      // 1. VALIDAR DÍA DE ATENCIÓN
      // -------------------------------------------------

      // Los días coinciden con los valores utilizados
      // actualmente por HorariosPanel.
      const diasSemana = [
        'Domingo',
        'Lunes',
        'Martes',
        'Miercoles',
        'Jueves',
        'Viernes',
        'Sabado',
      ];

      const numeroDia = new Date(
        `${formulario.fecha}T12:00:00`
      ).getDay();

      const diaSeleccionado = diasSemana[numeroDia];

      if (diaSeleccionado === 'Domingo') {
        throw new Error(
          'La clínica no tiene días de atención configurados para los domingos.'
        );
      }

      // -------------------------------------------------
      // 2. VALIDAR HORARIO LABORAL DEL MÉDICO
      // -------------------------------------------------

      const { data: horarios, error: errorHorario } =
        await supabase
          .from('horarios')
          .select('hora_inicio, hora_fin')
          .eq('medico_id', idMedico)
          .eq('dia', diaSeleccionado);

      if (errorHorario) throw errorHorario;

      const horaElegida = formulario.hora.slice(0, 5);

      const dentroDeHorario = (horarios ?? []).some(
        (horario) => {
          const inicio = horario.hora_inicio.slice(0, 5);
          const fin = horario.hora_fin.slice(0, 5);

          return (
            horaElegida >= inicio &&
            horaElegida < fin
          );
        }
      );

      if (!dentroDeHorario) {
        throw new Error(
          `El médico no tiene disponibilidad el día ${diaSeleccionado} a las ${horaElegida}. Revisa sus horarios de atención.`
        );
      }

      // -------------------------------------------------
      // 3. VERIFICAR SI YA EXISTE UNA CITA EN ESA HORA
      // -------------------------------------------------

      const { data: citasExistentes, error: errorDisponibilidad } =
        await supabase
          .from('citas')
          .select('id')
          .eq('medico_id', idMedico)
          .eq('fecha', formulario.fecha)
          .eq('hora', formulario.hora)
          .neq('estado', 'cancelada');

      if (errorDisponibilidad) throw errorDisponibilidad;

      if (citasExistentes && citasExistentes.length > 0) {
        throw new Error(
          'El médico ya tiene una cita registrada en esa fecha y hora. Selecciona otro horario.'
        );
      }

      // -------------------------------------------------
      // 4. INSERTAR Y RECUPERAR EL ID DE LA CITA
      // -------------------------------------------------

      const { data: nuevaCita, error: errorInsertar } =
        await supabase
          .from('citas')
          .insert({
            paciente_id: pacienteId,
            medico_id: idMedico,
            especialidad: formulario.especialidad.trim(),
            fecha: formulario.fecha,
            hora: formulario.hora,
            motivo_consulta: formulario.motivo_consulta.trim(),
            descripcion: formulario.descripcion.trim(),
            estado: 'pendiente',
            plan_consulta_id: null,
          })
          .select(`
            id,
            paciente_id,
            medico_id,
            especialidad,
            fecha,
            hora,
            motivo_consulta,
            descripcion,
            estado,
            plan_consulta_id,
            medicos (
              id,
              nombres,
              apellidos
            )
          `)
          .single();

      if (errorInsertar) throw errorInsertar;

      if (!nuevaCita?.id) {
        throw new Error(
          'La cita se guardó, pero no se pudo recuperar su identificador.'
        );
      }

      const citaRegistrada = nuevaCita as CitaAtencion;

      setCitas((actuales) => [
        citaRegistrada,
        ...actuales.filter(
          (cita) => cita.id !== citaRegistrada.id
        ),
      ]);

      onSeleccionarCita(citaRegistrada);

      setMostrarFormulario(false);

      setFormulario((actual) => ({
        ...actual,
        motivo_consulta: '',
        descripcion: '',
      }));

      setMensajeExito(
        `Cita registrada correctamente. Código de cita: #${citaRegistrada.id}.`
      );
    } catch (err) {
      console.error('Error al registrar cita:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la cita.'
      );
    } finally {
      setGuardando(false);
    }
  };

  // =====================================================
  // CITA SELECCIONADA
  // =====================================================

  const citaSeleccionada = citas.find(
    (cita) => cita.id === citaSeleccionadaId
  ) ?? null;

  const puedeProgramar = [
    'admin',
    'administrador',
    'recepcionista',
    'medico',
  ].includes(userRole);

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">

      {/* ENCABEZADO */}

      <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-5 dark:border-slate-800 sm:px-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
          <CalendarDays className="h-5 w-5" />
        </div>

        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Paso 2 de 5
          </span>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Selección de cita
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Selecciona una cita existente o programa una nueva.
          </p>
        </div>
      </div>

      <div className="space-y-5 p-5 sm:p-6">

        {/* MENSAJES */}

        {mensajeExito && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            {mensajeExito}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* CITA YA SELECCIONADA */}

        {citaSeleccionada ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-500/20 dark:bg-emerald-500/[0.05]">

            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 dark:bg-slate-900 dark:text-emerald-300">
                  <CheckCircle2 className="h-5 w-5" />
                </div>

                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Cita seleccionada
                  </span>

                  <h3 className="mt-1 text-base font-black text-slate-900 dark:text-white">
                    Cita #{citaSeleccionada.id}
                  </h3>

                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {citaSeleccionada.especialidad}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex w-fit items-center rounded-full border px-3 py-1.5 text-xs font-bold ${obtenerClaseEstado(citaSeleccionada.estado)}`}
              >
                {obtenerNombreEstado(citaSeleccionada.estado)}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-emerald-200/70 pt-4 dark:border-emerald-500/20 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Fecha
                </span>
                <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {formatearFecha(citaSeleccionada.fecha)}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Hora
                </span>
                <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {formatearHora(citaSeleccionada.hora)}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Médico
                </span>
                <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {citaSeleccionada.medicos?.[0]
  ? `Dr. ${citaSeleccionada.medicos[0].nombres} ${citaSeleccionada.medicos[0].apellidos}`
  : `Médico #${citaSeleccionada.medico_id}`}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Especialidad
                </span>
                <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {citaSeleccionada.especialidad}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-emerald-200/70 bg-white/70 p-3 dark:border-emerald-500/20 dark:bg-slate-900/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Motivo de consulta
              </span>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                {citaSeleccionada.motivo_consulta || 'Sin motivo registrado'}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-200/70 pt-4 dark:border-emerald-500/20">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                El identificador de la cita se conservará para vincular
                los siguientes registros clínicos.
              </p>

              <button
                type="button"
                onClick={() => onSeleccionarCita(null)}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/20 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
              >
                <X className="h-4 w-4" />
                Cambiar cita
              </button>
            </div>
          </div>
        ) : (

          <>
            {/* LISTA DE CITAS EXISTENTES */}

            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Citas registradas
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Citas no canceladas del paciente seleccionado.
                  </p>
                </div>

                {!cargandoCitas && citas.length > 0 && (
                  <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                    {citas.length} {citas.length === 1 ? 'cita' : 'citas'}
                  </span>
                )}
              </div>

              {cargandoCitas ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 p-8 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <Loader2 className="h-5 w-5 animate-spin text-cyan-600" />
                  Consultando citas...
                </div>
              ) : citas.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-9 text-center dark:border-slate-700 dark:bg-slate-950/30">
                  <CalendarDays className="mx-auto h-8 w-8 text-slate-400" />
                  <h4 className="mt-3 text-sm font-bold text-slate-800 dark:text-white">
                    No hay citas disponibles
                  </h4>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Este paciente no tiene citas no canceladas que puedas
                    seleccionar. Puedes programar una nueva.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {citas.map((cita) => (
                    <button
                      key={cita.id}
                      type="button"
                      onClick={() => seleccionarCita(cita)}
                      className="flex w-full flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-cyan-300 hover:bg-cyan-50/40 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-cyan-500/40 dark:hover:bg-cyan-500/[0.04] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                          <CalendarDays className="h-5 w-5" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                              Cita #{cita.id}
                            </h4>

                            <span
                              className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${obtenerClaseEstado(cita.estado)}`}
                            >
                              {obtenerNombreEstado(cita.estado)}
                            </span>
                          </div>

                          <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {cita.especialidad}
                          </p>

                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays className="h-3.5 w-3.5" />
                              {formatearFecha(cita.fecha)}
                            </span>

                            <span className="inline-flex items-center gap-1.5">
                              <Clock3 className="h-3.5 w-3.5" />
                              {formatearHora(cita.hora)}
                            </span>

                            <span className="inline-flex items-center gap-1.5">
                              <UserRound className="h-3.5 w-3.5" />
                              {cita.medicos?.[0]
  ? `Dr. ${cita.medicos[0].nombres} ${cita.medicos[0].apellidos}`
  : `Médico #${cita.medico_id}`}
                            </span>
                          </div>

                          <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                            {cita.motivo_consulta || 'Sin motivo registrado'}
                          </p>
                        </div>
                      </div>

                      <span className="inline-flex shrink-0 items-center gap-1 self-end text-xs font-bold text-cyan-700 dark:text-cyan-400 sm:self-center">
                        Seleccionar
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* NUEVA CITA */}

            {puedeProgramar && (
              <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                {!mostrarFormulario ? (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        ¿Necesitas programar otra cita?
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Registra una nueva cita sin salir del proceso de atención.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setMostrarFormulario(true);
                        setError('');
                        setMensajeExito('');
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-cyan-700 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                    >
                      <Plus className="h-4 w-4" />
                      Programar cita
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={guardarNuevaCita}
                    className="space-y-5 rounded-2xl border border-cyan-100 bg-cyan-50/40 p-5 dark:border-cyan-500/20 dark:bg-cyan-500/[0.03]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-cyan-700 dark:bg-slate-900 dark:text-cyan-300">
                          <CalendarDays className="h-5 w-5" />
                        </div>

                        <div>
                          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                            Programar nueva cita
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Se comprobará la disponibilidad laboral del médico.
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setMostrarFormulario(false);
                          setError('');
                        }}
                        aria-label="Cerrar formulario"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* MÉDICO */}

                    <div>
                      <label className="mb-2 block text-xs font-bold text-slate-600 dark:text-slate-300">
                        Médico especialista *
                      </label>

                      {userRole === 'medico' ? (
                        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                          <Stethoscope className="h-4 w-4 text-cyan-600" />
                          {medicos[0]
                            ? `Dr. ${medicos[0].nombres} ${medicos[0].apellidos}`
                            : 'Médico asignado'}
                        </div>
                      ) : (
                        <select
                          required
                          value={formulario.medico_id}
                          onChange={(e) => seleccionarMedico(e.target.value)}
                          disabled={cargandoMedicos || guardando}
                          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          <option value="">
                            Selecciona un médico
                          </option>

                          {medicos.map((medico) => (
                            <option key={medico.id} value={medico.id}>
                              Dr. {medico.nombres} {medico.apellidos}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* ESPECIALIDAD */}

                    <div>
                      <label className="mb-2 block text-xs font-bold text-slate-600 dark:text-slate-300">
                        Especialidad *
                      </label>

                      {especialidades.length > 0 ? (
                        <select
                          required
                          value={formulario.especialidad}
                          onChange={(e) =>
                            actualizarCampo('especialidad', e.target.value)
                          }
                          disabled={guardando}
                          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          <option value="">
                            Selecciona una especialidad
                          </option>

                          {especialidades.map((especialidad) => (
                            <option key={especialidad} value={especialidad}>
                              {especialidad}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          required
                          value={formulario.especialidad}
                          onChange={(e) =>
                            actualizarCampo('especialidad', e.target.value)
                          }
                          disabled={guardando || !formulario.medico_id}
                          placeholder="Escribe la especialidad"
                          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      )}
                    </div>

                    {/* FECHA Y HORA */}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-xs font-bold text-slate-600 dark:text-slate-300">
                          Fecha *
                        </label>

                        <input
                          type="date"
                          min={obtenerFechaLocal()}
                          required
                          value={formulario.fecha}
                          onChange={(e) =>
                            actualizarCampo('fecha', e.target.value)
                          }
                          disabled={guardando}
                          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label className="mb-2 block text-xs font-bold text-slate-600 dark:text-slate-300">
                          Hora *
                        </label>

                        <input
                          type="time"
                          required
                          value={formulario.hora}
                          onChange={(e) =>
                            actualizarCampo('hora', e.target.value)
                          }
                          disabled={guardando}
                          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    {/* MOTIVO */}

                    <div>
                      <label className="mb-2 block text-xs font-bold text-slate-600 dark:text-slate-300">
                        Motivo de consulta *
                      </label>

                      <input
                        required
                        value={formulario.motivo_consulta}
                        onChange={(e) =>
                          actualizarCampo('motivo_consulta', e.target.value)
                        }
                        disabled={guardando}
                        placeholder="Ej. Evaluación odontológica"
                        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    {/* DESCRIPCIÓN */}

                    <div>
                      <label className="mb-2 block text-xs font-bold text-slate-600 dark:text-slate-300">
                        Descripción adicional
                      </label>

                      <textarea
                        rows={3}
                        value={formulario.descripcion}
                        onChange={(e) =>
                          actualizarCampo('descripcion', e.target.value)
                        }
                        disabled={guardando}
                        placeholder="Información adicional de la cita..."
                        className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    {/* AYUDA */}

                    <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 dark:border-blue-500/20 dark:bg-blue-500/[0.05]">
                      <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                      <p className="text-xs leading-5 text-blue-800 dark:text-blue-300">
                        La cita se registrará con estado pendiente. La fecha y
                        hora deberán estar dentro del horario configurado para
                        el médico.
                      </p>
                    </div>

                    {/* BOTONES */}

                    <div className="flex flex-col-reverse gap-3 border-t border-cyan-100 pt-5 dark:border-cyan-500/20 sm:flex-row sm:justify-end">
                      <button
                        type="button"
                        onClick={() => setMostrarFormulario(false)}
                        disabled={guardando}
                        className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Cancelar
                      </button>

                      <button
                        type="submit"
                        disabled={guardando || cargandoMedicos}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                      >
                        {guardando ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}

                        {guardando
                          ? 'Guardando cita...'
                          : 'Guardar y seleccionar cita'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};

export default PasoCitaAtencion;
