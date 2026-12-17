import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import PasoCitaAtencion, {
  type CitaAtencion,
} from './PasoCitaAtencion';
import PasoHistoriaClinicaAtencion, {
  type HistoriaClinicaAtencion,
} from './PasoHistoriaClinicaAtencion';
import Odontograma from './Odontograma';
import { PlanTratamientoPanel } from './PlanTratamientoPanel';

import {
  Search,
  UserPlus,
  UserRound,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronRight,
  FileText,
  Users,
  Stethoscope,
  CalendarDays,
  Clock3,
  ClipboardCheck,
} from 'lucide-react';

// =====================================================
// TIPOS
// =====================================================

interface Paciente {
  id: number;
  nombres: string;
  apellidos: string;
  dni: string;
  telefono?: string | null;
  fecha_nacimiento?: string | null;
  sexo?: string | null;
  correo?: string | null;
  ciudad?: string | null;
  nombre_apoderado?: string | null;
  telefono_apoderado?: string | null;
  direccion?: string | null;
  estado?: string | null;
}

interface FormularioPaciente {
  nombres: string;
  apellidos: string;
  dni: string;
  telefono: string;
  fecha_nacimiento: string;
  sexo: string;
  correo: string;
  ciudad: string;
  nombre_apoderado: string;
  telefono_apoderado: string;
  direccion: string;
}

const formularioInicial: FormularioPaciente = {
  nombres: '',
  apellidos: '',
  dni: '',
  telefono: '',
  fecha_nacimiento: '',
  sexo: 'Masculino',
  correo: '',
  ciudad: '',
  nombre_apoderado: '',
  telefono_apoderado: '',
  direccion: '',
};

const CAMPOS_PACIENTE = `
  id,
  nombres,
  apellidos,
  dni,
  telefono,
  fecha_nacimiento,
  sexo,
  correo,
  ciudad,
  nombre_apoderado,
  telefono_apoderado,
  direccion,
  estado
`;

// =====================================================
// COMPONENTE PRINCIPAL
// =====================================================

const NuevaAtencion: React.FC = () => {
  // Usuario y permisos
  const [userRole, setUserRole] = useState('');
  const [medicoId, setMedicoId] = useState<number | null>(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(true);

  // Búsqueda y selección de paciente
  const [terminoBusqueda, setTerminoBusqueda] = useState('');
  const [pacientesEncontrados, setPacientesEncontrados] =
    useState<Paciente[]>([]);
  const [pacienteSeleccionado, setPacienteSeleccionado] =
    useState<Paciente | null>(null);

  const [buscando, setBuscando] = useState(false);

  // Selección de cita
  const [citaSeleccionada, setCitaSeleccionada] =
    useState<CitaAtencion | null>(null);

  // Control de navegación entre las etapas de atención.
  const [pasoActual, setPasoActual] = useState<number>(1);

  // Historia clínica y estado del odontograma de la atención actual.
  const [historiaGuardada, setHistoriaGuardada] =
    useState<HistoriaClinicaAtencion | null>(null);
  const [odontogramaGuardado, setOdontogramaGuardado] = useState(false);
  const [planTratamientoGuardado, setPlanTratamientoGuardado] = useState(false);
  // Cierre de la consulta actual.
  const [atencionFinalizada, setAtencionFinalizada] = useState(false);
  const [modalCierre, setModalCierre] = useState<'confirmacion' | 'exito' | null>(null);
  const [finalizandoAtencion, setFinalizandoAtencion] = useState(false);
  const [errorCierreAtencion, setErrorCierreAtencion] = useState('');

  // Registro de paciente
  const [mostrarRegistro, setMostrarRegistro] = useState(false);
  const [nuevoPaciente, setNuevoPaciente] =
    useState<FormularioPaciente>(formularioInicial);

  const [guardandoPaciente, setGuardandoPaciente] = useState(false);

  // Mensajes
  const [errorGeneral, setErrorGeneral] = useState('');
  const [errorBusqueda, setErrorBusqueda] = useState('');
  const [mensajeExito, setMensajeExito] = useState('');

  // =====================================================
  // CARGAR USUARIO Y PERFIL
  // =====================================================

  useEffect(() => {
    let activo = true;

    const inicializar = async () => {
      try {
        const {
          data: { user },
          error: errorUsuario,
        } = await supabase.auth.getUser();

        if (errorUsuario) throw errorUsuario;

        if (!user) {
          throw new Error(
            'No se encontró una sesión activa. Inicia sesión nuevamente.'
          );
        }

        const { data: perfil, error: errorPerfil } = await supabase
          .from('perfiles')
          .select('rol')
          .eq('id', user.id)
          .single();

        if (errorPerfil) throw errorPerfil;

        if (!perfil?.rol) {
          throw new Error('No se pudo identificar el perfil del usuario.');
        }

        if (activo) {
          setUserRole(perfil.rol);
        }

        // Si el usuario es médico, identificar su registro.
        if (perfil.rol === 'medico') {
          const { data: medico, error: errorMedico } = await supabase
            .from('medicos')
            .select('id')
            .eq('auth_user_id', user.id)
            .maybeSingle();

          if (errorMedico) throw errorMedico;

          if (!medico) {
            throw new Error(
              'No se encontró el registro del médico asociado a tu usuario.'
            );
          }

          if (activo) {
            setMedicoId(medico.id);
          }
        }
      } catch (error) {
        console.error('Error al inicializar Nueva atención:', error);

        if (activo) {
          setErrorGeneral(
            error instanceof Error
              ? error.message
              : 'No se pudo cargar la información del usuario.'
          );
        }
      } finally {
        if (activo) {
          setCargandoPerfil(false);
        }
      }
    };

    void inicializar();

    return () => {
      activo = false;
    };
  }, []);

  // =====================================================
  // BUSCAR PACIENTES
  // =====================================================

  useEffect(() => {
    let activo = true;

    const termino = terminoBusqueda.trim();

    if (
      cargandoPerfil ||
      errorGeneral ||
      termino.length < 2 ||
      pacienteSeleccionado
    ) {
      setPacientesEncontrados([]);
      setBuscando(false);
      return;
    }

    const timeout = window.setTimeout(async () => {
      try {
        setBuscando(true);
        setErrorBusqueda('');

        // Para médicos, limitar los resultados a pacientes
        // que tengan citas asociadas con ese médico.
        let idsPacientesMedico: number[] = [];

        if (userRole === 'medico') {
          if (!medicoId) {
            throw new Error(
              'No se identificó al médico para realizar la búsqueda.'
            );
          }

          const { data: citas, error: errorCitas } = await supabase
            .from('citas')
            .select('paciente_id')
            .eq('medico_id', medicoId);

          if (errorCitas) throw errorCitas;

          idsPacientesMedico = [
            ...new Set((citas ?? []).map((cita) => cita.paciente_id)),
          ];

          if (idsPacientesMedico.length === 0) {
            if (activo) setPacientesEncontrados([]);
            return;
          }
        }

        // Evitar caracteres especiales en los filtros.
        const texto = termino
          .replace(/[,%()]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        if (!texto) {
          if (activo) setPacientesEncontrados([]);
          return;
        }

        const construirConsulta = () => {
          let consulta = supabase
            .from('pacientes')
            .select(CAMPOS_PACIENTE)
            .order('id', { ascending: false })
            .limit(8);

          if (userRole === 'medico') {
            consulta = consulta.in('id', idsPacientesMedico);
          }

          return consulta;
        };

        const palabras = texto.split(' ').filter(Boolean);

        const consultas = [
          construirConsulta().ilike('dni', `%${texto}%`),
          construirConsulta().ilike('nombres', `%${texto}%`),
          construirConsulta().ilike('apellidos', `%${texto}%`),
        ];

        // Permitir también búsquedas por nombre y apellido juntos.
        if (palabras.length >= 2) {
          const primero = palabras[0];
          const ultimo = palabras[palabras.length - 1];

          consultas.push(
            construirConsulta()
              .ilike('nombres', `%${primero}%`)
              .ilike('apellidos', `%${ultimo}%`)
          );

          consultas.push(
            construirConsulta()
              .ilike('nombres', `%${ultimo}%`)
              .ilike('apellidos', `%${primero}%`)
          );
        }

        const resultados = await Promise.all(consultas);

        const pacientesUnicos = new Map<number, Paciente>();

        for (const resultado of resultados) {
          if (resultado.error) throw resultado.error;

          for (const paciente of resultado.data ?? []) {
            pacientesUnicos.set(
              paciente.id,
              paciente as Paciente
            );
          }
        }

        if (activo) {
          setPacientesEncontrados(
            Array.from(pacientesUnicos.values()).slice(0, 12)
          );
        }
      } catch (error) {
        console.error('Error al buscar pacientes:', error);

        if (activo) {
          setPacientesEncontrados([]);
          setErrorBusqueda(
            'No se pudo realizar la búsqueda. Comprueba tu conexión e inténtalo nuevamente.'
          );
        }
      } finally {
        if (activo) {
          setBuscando(false);
        }
      }
    }, 350);

    return () => {
      activo = false;
      window.clearTimeout(timeout);
    };
  }, [
    terminoBusqueda,
    userRole,
    medicoId,
    pacienteSeleccionado,
    cargandoPerfil,
    errorGeneral,
  ]);

  // =====================================================
  // SELECCIONAR PACIENTE
  // =====================================================

  const seleccionarPaciente = (paciente: Paciente) => {
    // Limpiar los datos clínicos asociados al paciente anterior.
    setCitaSeleccionada(null);
    setHistoriaGuardada(null);
    setOdontogramaGuardado(false);
    setPlanTratamientoGuardado(false);
    setAtencionFinalizada(false);
    setModalCierre(null);
    setErrorCierreAtencion('');
    setPasoActual(1);

    setPacienteSeleccionado(paciente);
    setTerminoBusqueda('');
    setPacientesEncontrados([]);
    setErrorBusqueda('');
    setMensajeExito('');
    setMostrarRegistro(false);
  };

  // =====================================================
  // CAMBIAR PACIENTE
  // =====================================================

  const cambiarPaciente = () => {
    // Limpiar la información vinculada al paciente anterior.
    setCitaSeleccionada(null);
    setHistoriaGuardada(null);
    setOdontogramaGuardado(false);
    setPlanTratamientoGuardado(false);
    setAtencionFinalizada(false);
    setModalCierre(null);
    setErrorCierreAtencion('');
    setPasoActual(1);

    setPacienteSeleccionado(null);
    setTerminoBusqueda('');
    setPacientesEncontrados([]);
    setErrorBusqueda('');
    setMensajeExito('');
  };

  // =====================================================
  // SELECCIONAR CITA DE LA ATENCIÓN
  // =====================================================

  const seleccionarCitaAtencion = (cita: CitaAtencion | null) => {
    setCitaSeleccionada(cita);
    setHistoriaGuardada(null);
    setOdontogramaGuardado(false);
    setPlanTratamientoGuardado(false);
    setAtencionFinalizada(false);
    setModalCierre(null);
    setErrorCierreAtencion('');

    // Se conserva el comportamiento de la versión que ya funciona:
    // al deseleccionar la cita, permanecer en el paso de citas.
    if (!cita) {
      setPasoActual(2);
    }
  };

  // =====================================================
  // FINALIZAR ATENCIÓN
  // =====================================================

  const finalizarAtencion = async () => {
    if (!pacienteSeleccionado || !citaSeleccionada) {
      setErrorCierreAtencion(
        'No se encontró el paciente o la cita de esta atención.'
      );
      return;
    }

    if (!historiaGuardada || !odontogramaGuardado || !planTratamientoGuardado) {
      setErrorCierreAtencion(
        'Antes de finalizar, debes guardar la historia clínica, el odontograma y el plan de tratamiento.'
      );
      return;
    }

    try {
      setFinalizandoAtencion(true);
      setErrorCierreAtencion('');

      // Verificar el estado actual de la cita antes de modificarlo.
      const { data: citaActual, error: errorConsulta } = await supabase
        .from('citas')
        .select('id, estado')
        .eq('id', citaSeleccionada.id)
        .eq('paciente_id', pacienteSeleccionado.id)
        .maybeSingle();

      if (errorConsulta) throw errorConsulta;

      if (!citaActual) {
        throw new Error(
          'No se encontró la cita seleccionada. Actualiza el módulo y vuelve a intentarlo.'
        );
      }

      const estadoActual = String(citaActual.estado ?? '')
        .trim()
        .toLowerCase();

      if (estadoActual === 'cancelada' || estadoActual === 'cancelado') {
        throw new Error(
          'Esta cita está cancelada y no puede marcarse como atendida.'
        );
      }

      // Si ya estaba atendida, permitir mostrar el cierre sin duplicar cambios.
      if (estadoActual !== 'atendida') {
        const { data: citaActualizada, error: errorActualizar } =
          await supabase
            .from('citas')
            .update({ estado: 'atendida' })
            .eq('id', citaSeleccionada.id)
            .eq('paciente_id', pacienteSeleccionado.id)
            .select('id')
            .maybeSingle();

        if (errorActualizar) throw errorActualizar;

        // Evitar mostrar éxito si las políticas de acceso impidieron actualizar.
        if (!citaActualizada) {
          throw new Error(
            'No se pudo actualizar el estado de la cita. Comprueba que tu usuario tenga permiso para marcar citas como atendidas.'
          );
        }
      }

      setAtencionFinalizada(true);
      setModalCierre('exito');
      setErrorCierreAtencion('');
    } catch (error) {
      console.error('Error al finalizar la atención:', error);
      setErrorCierreAtencion(
        error instanceof Error
          ? error.message
          : 'No se pudo finalizar la consulta. Inténtalo nuevamente.'
      );
    } finally {
      setFinalizandoAtencion(false);
    }
  };

  // =====================================================
  // INICIAR UNA NUEVA ATENCIÓN
  // =====================================================

  const iniciarNuevaAtencion = () => {
    // Limpiar únicamente los estados temporales del módulo.
    // Los registros ya guardados en Supabase no se eliminan.
    setCitaSeleccionada(null);
    setHistoriaGuardada(null);
    setOdontogramaGuardado(false);
    setPlanTratamientoGuardado(false);
    setAtencionFinalizada(false);
    setModalCierre(null);
    setFinalizandoAtencion(false);
    setErrorCierreAtencion('');

    setPacienteSeleccionado(null);
    setTerminoBusqueda('');
    setPacientesEncontrados([]);
    setBuscando(false);
    setMostrarRegistro(false);
    setNuevoPaciente(formularioInicial);

    setErrorBusqueda('');
    setMensajeExito('');
    setPasoActual(1);
  };

  // =====================================================
  // ACTUALIZAR FORMULARIO
  // =====================================================

  const actualizarCampo = (
    campo: keyof FormularioPaciente,
    valor: string
  ) => {
    setNuevoPaciente((actual) => ({
      ...actual,
      [campo]: valor,
    }));
  };

  // =====================================================
  // REGISTRAR NUEVO PACIENTE
  // =====================================================

  const registrarPaciente = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (userRole === 'medico') {
      setErrorBusqueda(
        'Tu perfil de médico no tiene permiso para registrar pacientes.'
      );
      return;
    }

    const nombres = nuevoPaciente.nombres.trim();
    const apellidos = nuevoPaciente.apellidos.trim();
    const dni = nuevoPaciente.dni.trim();

    if (!nombres || !apellidos || !dni) {
      setErrorBusqueda(
        'Nombres, apellidos y DNI son campos obligatorios.'
      );
      return;
    }

    try {
      setGuardandoPaciente(true);
      setErrorBusqueda('');
      setMensajeExito('');

      // Comprobar que no exista otro paciente con el mismo DNI.
      const { data: pacienteExistente, error: errorDuplicado } =
        await supabase
          .from('pacientes')
          .select('id')
          .eq('dni', dni)
          .limit(1)
          .maybeSingle();

      if (errorDuplicado) throw errorDuplicado;

      if (pacienteExistente) {
        throw new Error(
          'Ya existe un paciente registrado con ese DNI. Búscalo y selecciónalo.'
        );
      }

      // Registrar en la misma tabla utilizada por PacientesPanel.
      // También recuperar el ID generado por Supabase.
      const { data: pacienteCreado, error: errorInsertar } =
        await supabase
          .from('pacientes')
          .insert({
            nombres,
            apellidos,
            dni,
            telefono: nuevoPaciente.telefono.trim(),
            fecha_nacimiento:
              nuevoPaciente.fecha_nacimiento || null,
            sexo: nuevoPaciente.sexo,
            correo: nuevoPaciente.correo.trim(),
            ciudad: nuevoPaciente.ciudad.trim(),
            nombre_apoderado:
              nuevoPaciente.nombre_apoderado.trim(),
            telefono_apoderado:
              nuevoPaciente.telefono_apoderado.trim(),
            direccion: nuevoPaciente.direccion.trim(),
            estado: 'Activo',
          })
          .select('*')
          .single();

      if (errorInsertar) throw errorInsertar;

      if (!pacienteCreado?.id) {
        throw new Error(
          'El paciente se registró, pero no se pudo recuperar su identificador.'
        );
      }

      // Limpiar una eventual selección anterior.
      setCitaSeleccionada(null);
      setHistoriaGuardada(null);
      setOdontogramaGuardado(false);
      setPlanTratamientoGuardado(false);
        setAtencionFinalizada(false);
      setModalCierre(null);
      setErrorCierreAtencion('');
      setPasoActual(1);

      // Guardar el paciente seleccionado en el estado del módulo.
      setPacienteSeleccionado(pacienteCreado as Paciente);

      setNuevoPaciente(formularioInicial);
      setMostrarRegistro(false);
      setPacientesEncontrados([]);
      setTerminoBusqueda('');

      setMensajeExito(
        'Paciente registrado y seleccionado correctamente.'
      );
    } catch (error) {
      console.error('Error al registrar paciente:', error);

      setErrorBusqueda(
        error instanceof Error
          ? error.message
          : 'No se pudo registrar el paciente.'
      );
    } finally {
      setGuardandoPaciente(false);
    }
  };

  // =====================================================
  // ESTILOS
  // =====================================================

  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/10';

  const labelClass =
    'mb-2 block text-xs font-bold text-slate-600 dark:text-slate-300';

  const puedeRegistrar =
    userRole === 'admin' || userRole === 'recepcionista';

  const iniciales = (paciente: Paciente) =>
    `${paciente.nombres?.charAt(0) ?? ''}${paciente.apellidos?.charAt(0) ?? ''}`
      .toUpperCase();

  // Nombre del médico asociado a la cita seleccionada.
  // Se conserva la misma relación medicos usada originalmente por Odontograma.
  const nombreMedico = citaSeleccionada
    ? `${citaSeleccionada.medicos?.[0]?.nombres ?? ''} ${citaSeleccionada.medicos?.[0]?.apellidos ?? ''}`.trim() || 'Médico asignado'
    : 'No especificado';

  // Etapas visibles en la barra superior.
  const pasosAtencion = [
    { numero: 1, nombre: 'Paciente' },
    { numero: 2, nombre: 'Cita' },
    { numero: 3, nombre: 'Historia clínica' },
    { numero: 4, nombre: 'Odontograma' },
    { numero: 5, nombre: 'Plan de tratamiento' },
    { numero: 6, nombre: 'Resumen y cierre' },
  ] as const;

  // Solo se puede navegar a una etapa cuando sus requisitos están listos.
  const puedeAccederPaso = (numero: number): boolean => {
    if (numero === 1) return true;
    if (numero === 2) return Boolean(pacienteSeleccionado);
    if (numero === 3) return Boolean(pacienteSeleccionado && citaSeleccionada);
    if (numero === 4) {
      return Boolean(pacienteSeleccionado && citaSeleccionada && historiaGuardada);
    }
    if (numero === 5) {
      return Boolean(
        pacienteSeleccionado &&
        citaSeleccionada &&
        historiaGuardada &&
        odontogramaGuardado
      );
    }
    if (numero === 6) {
      return Boolean(
        pacienteSeleccionado &&
        citaSeleccionada &&
        historiaGuardada &&
        odontogramaGuardado &&
        planTratamientoGuardado
      );
    }
    return false;
  };

  const pasoCompletado = (numero: number): boolean => {
    if (numero === 1) return Boolean(pacienteSeleccionado);
    if (numero === 2) return Boolean(citaSeleccionada);
    if (numero === 3) return Boolean(historiaGuardada);
    if (numero === 4) return odontogramaGuardado;
    if (numero === 5) return planTratamientoGuardado;
    if (numero === 6) return atencionFinalizada;
    return false;
  };

  // =====================================================
  // CARGANDO PERFIL
  // =====================================================

  if (cargandoPerfil) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-600" />
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Preparando el módulo de atención...
        </p>
      </div>
    );
  }

  // =====================================================
  // ERROR DE PERFIL
  // =====================================================

  if (errorGeneral) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-rose-50 p-6 dark:border-rose-500/20 dark:bg-rose-500/10">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
          <div>
            <h2 className="font-bold text-rose-800 dark:text-rose-300">
              No se pudo iniciar Nueva atención
            </h2>
            <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">
              {errorGeneral}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // =====================================================
  // VISTA PRINCIPAL
  // =====================================================

  return (
    <div className="mx-auto w-full max-w-[1450px] space-y-6 pb-10">

      {/* ENCABEZADO */}

      <section className="relative isolate overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="pointer-events-none absolute -right-20 -top-24 -z-10 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />

        <div className="flex flex-col gap-5 p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-cyan-100 bg-cyan-50 text-cyan-700 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300">
              <Stethoscope className="h-7 w-7" />
            </div>

            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Gestión de atención
              </span>

              <h1 className="mt-3 text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                Nueva atención
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                Gestiona el proceso de atención odontológica desde la
                identificación del paciente hasta su plan de tratamiento.
              </p>
            </div>
          </div>

          {/* PESTAÑAS DE NAVEGACIÓN DEL PROCESO */}

          <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
            <div className="flex gap-2 overflow-x-auto pb-2">
              {pasosAtencion.map((paso) => {
                const activo = pasoActual === paso.numero;
                const habilitado = puedeAccederPaso(paso.numero);
                const completado = pasoCompletado(paso.numero);

                return (
                  <button
                    key={paso.numero}
                    type="button"
                    disabled={!habilitado}
                    onClick={() => setPasoActual(paso.numero)}
                    aria-current={activo ? 'step' : undefined}
                    className={`relative flex min-w-[155px] flex-1 items-center gap-2 rounded-t-xl border px-3 py-3 text-left transition-all duration-200 ${
                      activo
                        ? 'border-cyan-300 bg-cyan-50 text-cyan-800 shadow-sm dark:border-cyan-500/40 dark:bg-cyan-500/10 dark:text-cyan-300'
                        : habilitado
                          ? 'border-slate-200 bg-slate-50 text-slate-600 hover:border-cyan-200 hover:bg-cyan-50/50 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300 dark:hover:border-cyan-500/30'
                          : 'cursor-not-allowed border-slate-100 bg-slate-50/50 text-slate-300 opacity-60 dark:border-slate-800 dark:bg-slate-950/20 dark:text-slate-600'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                        completado
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : activo
                            ? 'bg-cyan-600 text-white dark:bg-cyan-400 dark:text-slate-950'
                            : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {completado ? <CheckCircle2 className="h-4 w-4" /> : paso.numero}
                    </span>

                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold">{paso.nombre}</span>
                      <span className="mt-0.5 block text-[10px] opacity-70">
                        {completado
                          ? 'Completado'
                          : habilitado
                            ? 'Disponible'
                            : paso.numero === 6
                              ? 'Pendiente de cierre'
                              : 'Bloqueado'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="mt-2 text-xs font-medium text-slate-400 dark:text-slate-500">
              Paso {pasoActual} de 6 · Completa cada etapa para continuar con la atención.
            </p>
          </div>
        </div>
      </section>

      {/* MENSAJE DE ÉXITO */}

      {mensajeExito && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          {mensajeExito}
        </div>
      )}

      {/* PASO 1: PACIENTE */}

      <section
        className={`${pasoActual === 1 ? 'block' : 'hidden'} overflow-visible rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900`}
      >

        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-5 dark:border-slate-800 sm:px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
            <Users className="h-5 w-5" />
          </div>

          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
              Paso 1 de 6
            </span>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Identificación del paciente
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Busca un expediente existente o registra un nuevo paciente.
            </p>
          </div>
        </div>

        <div className="space-y-6 p-5 sm:p-6">

          {/* PACIENTE YA SELECCIONADO */}

          {pacienteSeleccionado ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-500/20 dark:bg-emerald-500/[0.05]">

              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-white text-lg font-black text-emerald-700 dark:border-emerald-500/20 dark:bg-slate-900 dark:text-emerald-300">
                    {iniciales(pacienteSeleccionado) || (
                      <UserRound className="h-6 w-6" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Paciente seleccionado
                    </span>

                    <h3 className="mt-1 text-lg font-black text-slate-900 dark:text-white">
                      {pacienteSeleccionado.nombres}{' '}
                      {pacienteSeleccionado.apellidos}
                    </h3>

                    <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      DNI: {pacienteSeleccionado.dni}
                      {' · '}
                      Código: #{pacienteSeleccionado.id}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={cambiarPaciente}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/20 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                >
                  <X className="h-4 w-4" />
                  Cambiar paciente
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 border-t border-emerald-200/70 pt-4 dark:border-emerald-500/20 sm:grid-cols-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Teléfono
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {pacienteSeleccionado.telefono || 'No registrado'}
                  </p>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Fecha de nacimiento
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {pacienteSeleccionado.fecha_nacimiento || 'No registrada'}
                  </p>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Estado
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {pacienteSeleccionado.estado || 'Activo'}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200/70 bg-white/70 p-3 dark:border-emerald-500/20 dark:bg-slate-900/60">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">
                  El identificador de este paciente se ha conservado en el
                  módulo y se utilizará para relacionar su cita y los
                  siguientes registros clínicos.
                </p>
              </div>
            </div>
          ) : (

            <>
              {/* BUSCADOR */}

              <div>
                <div className="mb-3 flex items-center gap-2">
                  <Search className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Buscar paciente existente
                  </h3>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                  <input
                    type="text"
                    value={terminoBusqueda}
                    onChange={(event) => {
                      setTerminoBusqueda(event.target.value);
                      setErrorBusqueda('');
                      setMostrarRegistro(false);
                    }}
                    placeholder="Ingresa DNI, nombres o apellidos..."
                    autoComplete="off"
                    className={`${inputClass} py-4 pl-12 pr-12`}
                  />

                  {buscando ? (
                    <Loader2 className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-cyan-600" />
                  ) : terminoBusqueda ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTerminoBusqueda('');
                        setPacientesEncontrados([]);
                        setErrorBusqueda('');
                      }}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>

                <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                  Escribe al menos dos caracteres para iniciar la búsqueda.
                </p>

                {/* RESULTADOS */}

                {terminoBusqueda.trim().length >= 2 && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">

                    {buscando ? (
                      <div className="flex items-center justify-center gap-2 p-5 text-sm text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin text-cyan-600" />
                        Buscando pacientes...
                      </div>
                    ) : pacientesEncontrados.length > 0 ? (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {pacientesEncontrados.map((paciente) => (
                          <button
                            key={paciente.id}
                            type="button"
                            onClick={() => seleccionarPaciente(paciente)}
                            className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-cyan-50/70 dark:hover:bg-cyan-500/[0.05]"
                          >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
                              <UserRound className="h-5 w-5" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-extrabold text-slate-800 dark:text-white">
                                {paciente.nombres} {paciente.apellidos}
                              </p>
                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                DNI: {paciente.dni}
                                {' · '}
                                {paciente.telefono || 'Sin teléfono'}
                              </p>
                            </div>

                            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    ) : !errorBusqueda && !buscando ? (
                      <div className="p-5 text-center">
                        <UserRound className="mx-auto h-7 w-7 text-slate-400" />
                        <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
                          No se encontraron pacientes
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Comprueba los datos ingresados o registra un nuevo paciente.
                        </p>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              {/* ERROR */}

              {errorBusqueda && (
                <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                  {errorBusqueda}
                </div>
              )}

              {/* REGISTRAR NUEVO */}

              {puedeRegistrar && (
                <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                  {!mostrarRegistro ? (
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          ¿El paciente todavía no está registrado?
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Puedes crear su expediente sin salir de Nueva atención.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setMostrarRegistro(true);
                          setErrorBusqueda('');
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-cyan-700 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                      >
                        <UserPlus className="h-4 w-4" />
                        Registrar paciente
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={registrarPaciente}
                      className="space-y-6 rounded-2xl border border-cyan-100 bg-cyan-50/40 p-5 dark:border-cyan-500/20 dark:bg-cyan-500/[0.03]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-cyan-700 dark:bg-slate-900 dark:text-cyan-300">
                            <UserPlus className="h-5 w-5" />
                          </div>

                          <div>
                            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                              Nuevo expediente
                            </h3>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              Completa los datos básicos del paciente.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setMostrarRegistro(false);
                            setNuevoPaciente(formularioInicial);
                            setErrorBusqueda('');
                          }}
                          aria-label="Cerrar registro"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white hover:text-slate-700 dark:hover:bg-slate-800"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      {/* DATOS PERSONALES */}

                      <div>
                        <h4 className="mb-4 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                          <FileText className="h-4 w-4" />
                          Datos personales
                        </h4>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label className={labelClass}>
                              Nombres *
                            </label>
                            <input
                              className={inputClass}
                              value={nuevoPaciente.nombres}
                              onChange={(e) =>
                                actualizarCampo('nombres', e.target.value)
                              }
                              placeholder="Nombres del paciente"
                              required
                            />
                          </div>

                          <div>
                            <label className={labelClass}>
                              Apellidos *
                            </label>
                            <input
                              className={inputClass}
                              value={nuevoPaciente.apellidos}
                              onChange={(e) =>
                                actualizarCampo('apellidos', e.target.value)
                              }
                              placeholder="Apellidos del paciente"
                              required
                            />
                          </div>

                          <div>
                            <label className={labelClass}>
                              DNI *
                            </label>
                            <input
                              className={inputClass}
                              value={nuevoPaciente.dni}
                              onChange={(e) =>
                                actualizarCampo('dni', e.target.value)
                              }
                              placeholder="Número de documento"
                              autoComplete="off"
                              required
                            />
                          </div>

                          <div>
                            <label className={labelClass}>
                              Sexo
                            </label>
                            <select
                              className={inputClass}
                              value={nuevoPaciente.sexo}
                              onChange={(e) =>
                                actualizarCampo('sexo', e.target.value)
                              }
                            >
                              <option value="Masculino">Masculino</option>
                              <option value="Femenino">Femenino</option>
                            </select>
                          </div>

                          <div>
                            <label className={labelClass}>
                              Fecha de nacimiento
                            </label>
                            <input
                              type="date"
                              className={inputClass}
                              value={nuevoPaciente.fecha_nacimiento}
                              onChange={(e) =>
                                actualizarCampo(
                                  'fecha_nacimiento',
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div>
                            <label className={labelClass}>
                              Teléfono
                            </label>
                            <input
                              type="tel"
                              className={inputClass}
                              value={nuevoPaciente.telefono}
                              onChange={(e) =>
                                actualizarCampo('telefono', e.target.value)
                              }
                              placeholder="Número de contacto"
                            />
                          </div>

                          <div>
                            <label className={labelClass}>
                              Correo electrónico
                            </label>
                            <input
                              type="email"
                              className={inputClass}
                              value={nuevoPaciente.correo}
                              onChange={(e) =>
                                actualizarCampo('correo', e.target.value)
                              }
                              placeholder="correo@ejemplo.com"
                            />
                          </div>

                          <div>
                            <label className={labelClass}>
                              Ciudad
                            </label>
                            <input
                              className={inputClass}
                              value={nuevoPaciente.ciudad}
                              onChange={(e) =>
                                actualizarCampo('ciudad', e.target.value)
                              }
                              placeholder="Ciudad o distrito"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className={labelClass}>
                              Dirección
                            </label>
                            <textarea
                              className={`${inputClass} min-h-[80px] resize-y`}
                              rows={2}
                              value={nuevoPaciente.direccion}
                              onChange={(e) =>
                                actualizarCampo('direccion', e.target.value)
                              }
                              placeholder="Dirección de residencia"
                            />
                          </div>
                        </div>
                      </div>

                      {/* APODERADO */}

                      <div className="rounded-xl border border-cyan-100 bg-white/70 p-4 dark:border-cyan-500/20 dark:bg-slate-900/60">
                        <h4 className="mb-4 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                          <ShieldCheck className="h-4 w-4" />
                          Tutor o apoderado
                        </h4>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label className={labelClass}>
                              Nombre completo
                            </label>
                            <input
                              className={inputClass}
                              value={nuevoPaciente.nombre_apoderado}
                              onChange={(e) =>
                                actualizarCampo(
                                  'nombre_apoderado',
                                  e.target.value
                                )
                              }
                              placeholder="Nombre del apoderado"
                            />
                          </div>

                          <div>
                            <label className={labelClass}>
                              Teléfono del apoderado
                            </label>
                            <input
                              type="tel"
                              className={inputClass}
                              value={nuevoPaciente.telefono_apoderado}
                              onChange={(e) =>
                                actualizarCampo(
                                  'telefono_apoderado',
                                  e.target.value
                                )
                              }
                              placeholder="Número de contacto"
                            />
                          </div>
                        </div>
                      </div>

                      {/* ERROR DE REGISTRO */}

                      {errorBusqueda && (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          {errorBusqueda}
                        </div>
                      )}

                      {/* BOTONES */}

                      <div className="flex flex-col-reverse gap-3 border-t border-cyan-100 pt-5 dark:border-cyan-500/20 sm:flex-row sm:justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setMostrarRegistro(false);
                            setNuevoPaciente(formularioInicial);
                            setErrorBusqueda('');
                          }}
                          disabled={guardandoPaciente}
                          className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Cancelar
                        </button>

                        <button
                          type="submit"
                          disabled={guardandoPaciente}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                        >
                          {guardandoPaciente ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <UserPlus className="h-4 w-4" />
                          )}

                          {guardandoPaciente
                            ? 'Guardando paciente...'
                            : 'Guardar y seleccionar paciente'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {!puedeRegistrar && userRole === 'medico' && (
                <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 dark:border-blue-500/20 dark:bg-blue-500/[0.05]">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
                  <p className="text-xs leading-5 text-blue-800 dark:text-blue-300">
                    Tu perfil permite seleccionar pacientes vinculados a tus
                    citas, pero el registro de nuevos pacientes corresponde
                    a recepción o administración.
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* CONTINUAR DESDE PACIENTE */}
        <div className="flex justify-end border-t border-slate-200 px-5 py-4 dark:border-slate-800 sm:px-6">
          <button
            type="button"
            disabled={!pacienteSeleccionado}
            onClick={() => setPasoActual(2)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
          >
            Continuar
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {pacienteSeleccionado && (
        <>
          {/* =====================================================
              PASO 2: CITA
          ===================================================== */}
          <div className={pasoActual === 2 ? 'block space-y-4' : 'hidden'}>
            <PasoCitaAtencion
              pacienteId={pacienteSeleccionado.id}
              userRole={userRole}
              medicoId={medicoId}
              citaSeleccionadaId={citaSeleccionada?.id ?? null}
              onSeleccionarCita={seleccionarCitaAtencion}
            />

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPasoActual(1)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Anterior
              </button>

              <button
                type="button"
                disabled={!citaSeleccionada}
                onClick={() => setPasoActual(3)}
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-extrabold text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-cyan-500 dark:text-slate-950"
              >
                Continuar
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* =====================================================
              PASO 3: HISTORIA CLÍNICA
          ===================================================== */}
          {citaSeleccionada && (
            <div className={pasoActual === 3 ? 'block space-y-4' : 'hidden'}>
              <PasoHistoriaClinicaAtencion
                paciente={{
                  id: pacienteSeleccionado.id,
                  nombres: pacienteSeleccionado.nombres,
                  apellidos: pacienteSeleccionado.apellidos,
                }}
                cita={{
                  id: citaSeleccionada.id,
                  paciente_id: citaSeleccionada.paciente_id,
                  medico_id: citaSeleccionada.medico_id,
                  fecha: citaSeleccionada.fecha,
                  hora: citaSeleccionada.hora,
                  especialidad: citaSeleccionada.especialidad,
                  motivo_consulta: citaSeleccionada.motivo_consulta,
                }}
                onGuardado={setHistoriaGuardada}
              />

              {historiaGuardada && (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      Historia clínica disponible
                    </p>
                    <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                      La historia clínica está vinculada al paciente y a la cita seleccionada.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPasoActual(2)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  Anterior
                </button>

                <button
                  type="button"
                  disabled={!historiaGuardada}
                  onClick={() => setPasoActual(4)}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-extrabold text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-cyan-500 dark:text-slate-950"
                >
                  Continuar
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* =====================================================
              PASO 4: ODONTOGRAMA
          ===================================================== */}
          {historiaGuardada && citaSeleccionada && (
            <div className={pasoActual === 4 ? 'block space-y-4' : 'hidden'}>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
                  <span className="text-xl">🦷</span>
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                    Paso 4 de 6
                  </span>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Evaluación odontológica
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Registra los hallazgos dentales y las propuestas de tratamiento.
                  </p>
                </div>
              </div>

              <Odontograma
                paciente={{
                  id: pacienteSeleccionado.id,
                  nombres: pacienteSeleccionado.nombres,
                  apellidos: pacienteSeleccionado.apellidos,
                  dni: pacienteSeleccionado.dni,
                  telefono: pacienteSeleccionado.telefono || '',
                  estado: pacienteSeleccionado.estado || 'Activo',
                }}
                medico={nombreMedico}
                medicoId={citaSeleccionada.medico_id}
                citaId={citaSeleccionada.id}
                onGuardado={() => setOdontogramaGuardado(true)}
              />

              {odontogramaGuardado && (
                <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  Odontograma guardado correctamente.
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPasoActual(3)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={!odontogramaGuardado}
                  onClick={() => setPasoActual(5)}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                >
                  Continuar al plan
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* =====================================================
              PASO 5: PLAN DE TRATAMIENTO
          ===================================================== */}
          {odontogramaGuardado && historiaGuardada && citaSeleccionada && (
            <div className={pasoActual === 5 ? 'block space-y-4' : 'hidden'}>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
                  <span className="text-xl">📋</span>
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                    Paso 5 de 6
                  </span>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Planificación del tratamiento
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Organiza manualmente los procedimientos en las consultas estimadas.
                  </p>
                </div>
              </div>

              <PlanTratamientoPanel
                paciente={{
                  id: pacienteSeleccionado.id,
                  nombres: pacienteSeleccionado.nombres,
                  apellidos: pacienteSeleccionado.apellidos,
                  dni: pacienteSeleccionado.dni,
                  telefono: pacienteSeleccionado.telefono ?? null,
                  sexo: pacienteSeleccionado.sexo ?? null,
                }}
                medicoId={citaSeleccionada.medico_id}
                citaId={citaSeleccionada.id}
                onGuardado={() => setPlanTratamientoGuardado(true)}
              />

              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPasoActual(4)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  Anterior
                </button>

                <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center">
                  {planTratamientoGuardado && (
                    <span className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-5 w-5" />
                      Plan guardado
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={!planTratamientoGuardado}
                    onClick={() => setPasoActual(6)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                  >
                    Continuar al resumen
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================
              PASO 6: RESUMEN Y CIERRE
          ===================================================== */}
          {historiaGuardada && odontogramaGuardado && planTratamientoGuardado && citaSeleccionada && (
            <div className={pasoActual === 6 ? 'block space-y-5' : 'hidden'}>
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-5 dark:border-slate-800 sm:px-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
                    <ClipboardCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                      Paso 6 de 6
                    </span>
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                      Resumen y cierre de la consulta
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Verifica los datos y los registros clínicos antes de finalizar esta atención.
                    </p>
                  </div>
                </div>

                <div className="space-y-5 p-5 sm:p-6">
                  {/* RESUMEN DEL PACIENTE */}
                  <div className="rounded-2xl border border-cyan-100 bg-cyan-50/50 p-5 dark:border-cyan-500/20 dark:bg-cyan-500/[0.04]">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-cyan-700 dark:bg-slate-900 dark:text-cyan-300">
                        <UserRound className="h-6 w-6" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                          Paciente atendido
                        </p>
                        <h3 className="mt-1 truncate text-lg font-black text-slate-900 dark:text-white">
                          {pacienteSeleccionado.nombres} {pacienteSeleccionado.apellidos}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          DNI: {pacienteSeleccionado.dni} · Código: #{pacienteSeleccionado.id}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* DATOS DE LA CITA */}
                  <div>
                    <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">
                      Información de la cita
                    </h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                        <div className="flex items-center gap-2 text-slate-400">
                          <CalendarDays className="h-4 w-4" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">Fecha</span>
                        </div>
                        <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                          {citaSeleccionada.fecha || 'No especificada'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                        <div className="flex items-center gap-2 text-slate-400">
                          <Clock3 className="h-4 w-4" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">Hora</span>
                        </div>
                        <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                          {String(citaSeleccionada.hora ?? '').slice(0, 5) || 'No especificada'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                        <div className="flex items-center gap-2 text-slate-400">
                          <Stethoscope className="h-4 w-4" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">Médico</span>
                        </div>
                        <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                          {nombreMedico}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Especialidad</span>
                        <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                          {citaSeleccionada.especialidad || 'No especificada'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 sm:col-span-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Motivo de consulta</span>
                        <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                          {citaSeleccionada.motivo_consulta || 'No especificado'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* VERIFICACIÓN DE REGISTROS */}
                  <div>
                    <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">
                      Registros clínicos de esta atención
                    </h3>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06]">
                        <div className="flex items-center gap-3">
                          <FileText className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-100">Historia clínica</span>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" /> Guardada
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06]">
                        <div className="flex items-center gap-3">
                          <span className="text-xl" aria-hidden="true">🦷</span>
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-100">Odontograma</span>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" /> Guardado
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06]">
                        <div className="flex items-center gap-3">
                          <ClipboardCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-100">Plan de tratamiento</span>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" /> Guardado
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/20 dark:bg-amber-500/[0.06]">
                    <p className="text-xs leading-5 text-amber-900 dark:text-amber-200">
                      <strong>Importante:</strong> finalizar esta consulta marcará como atendida únicamente la cita seleccionada. Las consultas futuras y los procedimientos pendientes del plan de tratamiento no se darán por finalizados.
                    </p>
                  </div>

                  {atencionFinalizada && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                      <CheckCircle2 className="h-5 w-5" />
                      Esta cita ya figura como atendida.
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:px-6">
                  <button
                    type="button"
                    onClick={() => setPasoActual(5)}
                    className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Volver al plan
                  </button>

                  <button
                    type="button"
                    disabled={atencionFinalizada || finalizandoAtencion}
                    onClick={() => {
                      setErrorCierreAtencion('');
                      setModalCierre('confirmacion');
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {atencionFinalizada ? 'Consulta atendida' : 'Finalizar consulta'}
                  </button>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {/* =====================================================
          MODAL CENTRADO: CONFIRMACIÓN DE CIERRE
      ===================================================== */}
      {modalCierre === 'confirmacion' && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !finalizandoAtencion) {
              setModalCierre(null);
              setErrorCierreAtencion('');
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-confirmar-cierre"
            className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="p-6 text-center sm:p-7">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
                <ClipboardCheck className="h-8 w-8" />
              </div>

              <h2
                id="titulo-confirmar-cierre"
                className="mt-5 text-xl font-black text-slate-900 dark:text-white"
              >
                ¿Finalizar esta consulta?
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
                La cita de <strong className="text-slate-700 dark:text-slate-200">{pacienteSeleccionado?.nombres} {pacienteSeleccionado?.apellidos}</strong> cambiará su estado a <strong className="text-slate-700 dark:text-slate-200">atendida</strong>. Los registros clínicos guardados se conservarán.
              </p>

              {errorCierreAtencion && (
                <div className="mt-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-left text-xs leading-5 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorCierreAtencion}</span>
                </div>
              )}

              <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
                <button
                  type="button"
                  disabled={finalizandoAtencion}
                  onClick={() => {
                    setModalCierre(null);
                    setErrorCierreAtencion('');
                  }}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  disabled={finalizandoAtencion}
                  onClick={() => void finalizarAtencion()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                >
                  {finalizandoAtencion ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Finalizando...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Sí, finalizar
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================
          MODAL CENTRADO: CONSULTA FINALIZADA
      ===================================================== */}
      {modalCierre === 'exito' && atencionFinalizada && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-consulta-finalizada"
            className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="p-6 text-center sm:p-8">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                <CheckCircle2 className="h-11 w-11" />
              </div>

              <h2
                id="titulo-consulta-finalizada"
                className="mt-5 text-2xl font-black text-slate-900 dark:text-white"
              >
                ¡Consulta finalizada!
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
                La cita se marcó como atendida correctamente. La historia clínica, el odontograma y el plan de tratamiento permanecen guardados.
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-400 dark:text-slate-500">
                Las próximas consultas del plan de tratamiento seguirán pendientes hasta que sean atendidas.
              </p>

              <button
                type="button"
                onClick={iniciarNuevaAtencion}
                className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-cyan-700 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
              >
                <UserPlus className="h-4 w-4" />
                Nueva atención
              </button>
            </div>
          </section>
        </div>
      )}

    </div>
  );
};

export default NuevaAtencion;
