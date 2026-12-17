
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Loader2,
  Save,
  UserRound,
} from "lucide-react";
import { supabase } from "../lib/supabase";

// =====================================================
// TIPOS
// =====================================================

interface PacienteHistoria {
  id: number;
  nombres: string;
  apellidos: string;
}

interface CitaHistoria {
  id: number;
  paciente_id: number;
  medico_id: number;
  fecha: string;
  hora: string;
  especialidad: string;
  motivo_consulta: string;
}

export interface HistoriaClinicaAtencion {
  id: number;
  paciente_id: number;
  medico_id: number;
  cita_id: number;
  motivo_consulta: string;
  diagnostico: string | null;
  tratamiento_realizado: string | null;
  observaciones: string | null;
  created_at: string;
}

interface Props {
  paciente: PacienteHistoria;
  cita: CitaHistoria;
  onGuardado: (historia: HistoriaClinicaAtencion) => void;
}

interface FormularioHistoria {
  motivo_consulta: string;
  diagnostico: string;
  tratamiento_realizado: string;
  observaciones: string;
}

const formularioInicial: FormularioHistoria = {
  motivo_consulta: "",
  diagnostico: "",
  tratamiento_realizado: "",
  observaciones: "",
};

// =====================================================
// COMPONENTE
// =====================================================

const PasoHistoriaClinicaAtencion: React.FC<Props> = ({
  paciente,
  cita,
  onGuardado,
}) => {
  const [formulario, setFormulario] =
    useState<FormularioHistoria>(formularioInicial);

  const [historiaExistente, setHistoriaExistente] =
    useState<HistoriaClinicaAtencion | null>(null);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [errorCarga, setErrorCarga] = useState("");

  // =====================================================
  // CONSULTAR SI LA CITA YA TIENE HISTORIA CLÍNICA
  // =====================================================

  useEffect(() => {
    let activo = true;

    const cargarHistoria = async () => {
      setCargando(true);
      setError("");
      setErrorCarga("");
      setHistoriaExistente(null);

      setFormulario({
        ...formularioInicial,
        motivo_consulta: cita.motivo_consulta || "",
      });

      if (
        !paciente.id ||
        !cita.id ||
        cita.paciente_id !== paciente.id ||
        !cita.medico_id
      ) {
        setErrorCarga(
          "No se pudo validar la relación entre el paciente, el médico y la cita."
        );
        setCargando(false);
        return;
      }

      try {
        const { data, error: errorConsulta } = await supabase
          .from("historias_clinicas")
          .select(`
            id,
            paciente_id,
            medico_id,
            cita_id,
            motivo_consulta,
            diagnostico,
            tratamiento_realizado,
            observaciones,
            created_at
          `)
          .eq("cita_id", cita.id)
          .order("created_at", { ascending: false })
          .limit(1);

        if (errorConsulta) throw errorConsulta;

        if (!activo) return;

        const encontrada = data?.[0] as
          | HistoriaClinicaAtencion
          | undefined;

        if (encontrada) {
          // Comprobar que la historia encontrada corresponde
          // al paciente y al profesional de la cita seleccionada.
          if (
            encontrada.paciente_id !== paciente.id ||
            encontrada.medico_id !== cita.medico_id
          ) {
            setErrorCarga(
              "La historia clínica encontrada no coincide con los datos de esta atención. Verifica el registro antes de continuar."
            );
            return;
          }

          setHistoriaExistente(encontrada);
        }
      } catch (err) {
        console.error(
          "Error al consultar la historia clínica de la cita:",
          err
        );

        if (activo) {
          setErrorCarga(
            "No se pudo verificar si esta cita ya tiene una historia clínica. No registres otra hasta comprobar la conexión e intentarlo nuevamente."
          );
        }
      } finally {
        if (activo) setCargando(false);
      }
    };

    void cargarHistoria();

    return () => {
      activo = false;
    };
  }, [paciente.id, cita.id]);

  // =====================================================
  // ACTUALIZAR FORMULARIO
  // =====================================================

  const actualizarCampo = (
    campo: keyof FormularioHistoria,
    valor: string
  ) => {
    setFormulario((actual) => ({
      ...actual,
      [campo]: valor,
    }));
  };

  // =====================================================
  // GUARDAR HISTORIA CLÍNICA
  // =====================================================

  const guardarHistoria = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (guardando || cargando || errorCarga) return;

    if (!paciente.id || !cita.id || cita.paciente_id !== paciente.id) {
      setError(
        "Los datos del paciente y de la cita no coinciden. Verifica la selección."
      );
      return;
    }

    if (!cita.medico_id) {
      setError("No se encontró el médico asociado a esta cita.");
      return;
    }

    if (historiaExistente) {
      setError(
        "Esta cita ya tiene una historia clínica. No se creará un registro duplicado."
      );
      return;
    }

    const motivo = formulario.motivo_consulta.trim();

    if (!motivo) {
      setError("El motivo de consulta es obligatorio.");
      return;
    }

    try {
      setGuardando(true);
      setError("");

      // Segunda comprobación inmediatamente antes del INSERT.
      // Evita duplicar la historia si ya fue registrada
      // después de abrir este componente.
      const { data: historiaPrevia, error: errorPrevia } =
        await supabase
          .from("historias_clinicas")
          .select(`
            id,
            paciente_id,
            medico_id,
            cita_id,
            motivo_consulta,
            diagnostico,
            tratamiento_realizado,
            observaciones,
            created_at
          `)
          .eq("cita_id", cita.id)
          .order("created_at", { ascending: false })
          .limit(1);

      if (errorPrevia) throw errorPrevia;

      if (historiaPrevia && historiaPrevia.length > 0) {
        const existente =
          historiaPrevia[0] as HistoriaClinicaAtencion;

        if (
          existente.paciente_id !== paciente.id ||
          existente.medico_id !== cita.medico_id
        ) {
          throw new Error(
            "Se encontró una historia clínica con datos diferentes a los de esta cita. Verifica el registro antes de continuar."
          );
        }

        setHistoriaExistente(existente);
        setError(
          "Esta cita ya tiene una historia clínica registrada. Puedes continuar sin crear otra."
        );
        return;
      }

      const { data, error: errorInsertar } = await supabase
        .from("historias_clinicas")
        .insert({
          paciente_id: paciente.id,
          medico_id: cita.medico_id,
          cita_id: cita.id,
          motivo_consulta: motivo,
          diagnostico: formulario.diagnostico.trim() || null,
          tratamiento_realizado:
            formulario.tratamiento_realizado.trim() || null,
          observaciones: formulario.observaciones.trim() || null,
        })
        .select(`
          id,
          paciente_id,
          medico_id,
          cita_id,
          motivo_consulta,
          diagnostico,
          tratamiento_realizado,
          observaciones,
          created_at
        `)
        .single();

      if (errorInsertar) throw errorInsertar;

      if (!data?.id) {
        throw new Error(
          "La historia clínica se guardó, pero no se pudo recuperar su identificador."
        );
      }

      const historiaGuardada = data as HistoriaClinicaAtencion;

      setHistoriaExistente(historiaGuardada);

      // Comunicar al componente principal que la historia
      // se guardó correctamente.
      onGuardado(historiaGuardada);
    } catch (err) {
      console.error("Error al guardar la historia clínica:", err);

      setError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar la historia clínica."
      );
    } finally {
      setGuardando(false);
    }
  };

  // =====================================================
  // CONTINUAR SI YA EXISTÍA UNA HISTORIA
  // =====================================================

  const continuarConHistoriaExistente = () => {
    if (!historiaExistente) return;

    onGuardado(historiaExistente);
  };

  // =====================================================
  // ESTILOS
  // =====================================================

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500";

  const labelClass =
    "mb-2 block text-sm font-bold text-slate-700 dark:text-slate-300";

  const fechaFormato = cita.fecha
    ? new Date(`${cita.fecha}T00:00:00`).toLocaleDateString("es-PE", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "No registrada";

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">

      {/* ENCABEZADO */}

      <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-5 dark:border-slate-800 sm:px-6">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
          <ClipboardList className="h-5 w-5" />
        </div>

        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
            Paso 3 de 5
          </span>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Historia clínica
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Registro de la información clínica correspondiente a esta atención.
          </p>
        </div>
      </div>

      <div className="space-y-6 p-5 sm:p-6">

        {/* DATOS DE LA ATENCIÓN */}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
            <div className="flex items-center gap-2 text-cyan-700 dark:text-cyan-300">
              <UserRound className="h-4 w-4" />
              <span className="text-[10px] font-extrabold uppercase tracking-wider">
                Paciente
              </span>
            </div>
            <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
              {paciente.nombres} {paciente.apellidos}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Paciente #{paciente.id}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
            <div className="flex items-center gap-2 text-cyan-700 dark:text-cyan-300">
              <CalendarDays className="h-4 w-4" />
              <span className="text-[10px] font-extrabold uppercase tracking-wider">
                Fecha de la cita
              </span>
            </div>
            <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
              {fechaFormato}
            </p>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Clock3 className="h-3.5 w-3.5" />
              {cita.hora || "Hora no registrada"}
              <span>·</span>
              {cita.especialidad || "Sin especialidad"}
            </div>
          </div>

        </div>

        {/* CARGANDO */}

        {cargando && (
          <div className="flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-7 dark:border-slate-700 dark:bg-slate-800/50">
            <Loader2 className="h-5 w-5 animate-spin text-cyan-600" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Verificando la historia clínica de esta cita...
            </p>
          </div>
        )}

        {/* ERROR DE CONSULTA */}

        {!cargando && errorCarga && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-500/20 dark:bg-rose-500/10">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="text-sm font-bold text-rose-800 dark:text-rose-300">
                  No se pudo verificar la historia clínica
                </p>
                <p className="mt-1 text-sm text-rose-700 dark:text-rose-300">
                  {errorCarga}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* HISTORIA YA REGISTRADA */}

        {!cargando && !errorCarga && historiaExistente && (
          <div className="space-y-4">

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h3 className="font-extrabold text-emerald-800 dark:text-emerald-300">
                    Historia clínica ya registrada
                  </h3>
                  <p className="mt-1 text-sm leading-5 text-emerald-700 dark:text-emerald-300">
                    Esta cita ya tiene una historia clínica asociada. Se conservará el registro existente y no se creará otro.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-slate-200 p-5 dark:border-slate-700">

              <div>
                <p className={labelClass}>Motivo de consulta</p>
                <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {historiaExistente.motivo_consulta || "Sin información"}
                </p>
              </div>

              <div>
                <p className={labelClass}>Diagnóstico</p>
                <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {historiaExistente.diagnostico || "Sin diagnóstico registrado"}
                </p>
              </div>

              <div>
                <p className={labelClass}>Tratamiento realizado</p>
                <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {historiaExistente.tratamiento_realizado || "Sin información registrada"}
                </p>
              </div>

              <div>
                <p className={labelClass}>Observaciones</p>
                <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {historiaExistente.observaciones || "Sin observaciones"}
                </p>
              </div>

            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={continuarConHistoriaExistente}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-cyan-700 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
              >
                Continuar al odontograma
              </button>
            </div>

          </div>
        )}

        {/* FORMULARIO NUEVO */}

        {!cargando && !errorCarga && !historiaExistente && (
          <form onSubmit={guardarHistoria} className="space-y-5">

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <label className={labelClass}>
                  Motivo de consulta
                </label>
                <span className="text-[10px] font-semibold text-slate-400">
                  Obligatorio
                </span>
              </div>

              <textarea
                rows={3}
                value={formulario.motivo_consulta}
                onChange={(e) =>
                  actualizarCampo("motivo_consulta", e.target.value)
                }
                placeholder="Describa el motivo por el cual el paciente acude a consulta..."
                required
                className={inputClass}
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Se ha recuperado el motivo registrado en la cita. Puedes completarlo si es necesario.
              </p>
            </div>

            <div>
              <label className={labelClass}>
                Diagnóstico
              </label>
              <textarea
                rows={3}
                value={formulario.diagnostico}
                onChange={(e) =>
                  actualizarCampo("diagnostico", e.target.value)
                }
                placeholder="Registre el diagnóstico clínico del paciente..."
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>
                Tratamiento realizado
              </label>
              <textarea
                rows={3}
                value={formulario.tratamiento_realizado}
                onChange={(e) =>
                  actualizarCampo("tratamiento_realizado", e.target.value)
                }
                placeholder="Describa los procedimientos realizados durante la atención..."
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>
                Observaciones
              </label>
              <textarea
                rows={3}
                value={formulario.observaciones}
                onChange={(e) =>
                  actualizarCampo("observaciones", e.target.value)
                }
                placeholder="Otras observaciones relevantes de la atención..."
                className={inputClass}
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                {error}
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-slate-200 pt-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-lg text-xs leading-5 text-slate-500 dark:text-slate-400">
                La historia se vinculará al paciente, al médico y a la cita seleccionada. Una vez guardada, no se creará otra historia para esa misma atención desde este paso.
              </p>

              <button
                type="submit"
                disabled={guardando || cargando}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
              >
                {guardando ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}

                {guardando
                  ? "Guardando historia..."
                  : "Guardar historia clínica"}
              </button>
            </div>

          </form>
        )}

      </div>
    </section>
  );
};

export default PasoHistoriaClinicaAtencion;
