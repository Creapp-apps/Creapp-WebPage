import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { LucideIcon } from 'lucide-react';
import { Check, ChevronRight, Hand, Inbox, Play, Plus, Sparkles, StickyNote, Trash2, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  TASK_COLORS,
  addTask,
  deleteTask,
  getTasks,
  restoreTask,
  subscribeTasks,
  updateTask,
  type Task,
  type TaskColor,
  type TaskStatus,
} from '@/lib/tasksService';

const COLOR_CLASS: Record<TaskColor, string> = {
  yellow: 'bg-amber-200 text-amber-950',
  pink: 'bg-pink-200 text-pink-950',
  mint: 'bg-emerald-200 text-emerald-950',
  sky: 'bg-sky-200 text-sky-950',
  violet: 'bg-violet-300 text-violet-950',
};
const DOT_CLASS: Record<TaskColor, string> = {
  yellow: 'bg-amber-300',
  pink: 'bg-pink-300',
  mint: 'bg-emerald-300',
  sky: 'bg-sky-300',
  violet: 'bg-violet-400',
};
const COLUMNS: { id: TaskStatus; label: string; hint: string; icon: LucideIcon }[] = [
  { id: 'todo', label: 'Pendiente', hint: 'Lo que llegó y todavía no empezó', icon: Inbox },
  { id: 'doing', label: 'En curso', hint: 'Lo que estás haciendo ahora', icon: Play },
];
const TUTORIAL_KEY = 'creapp_tasks_tutorial_dismissed';

const tilt = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 30) - 15) / 10; // -1.5 .. 1.5 grados
};

const byPosition = (a: Task, b: Task) => a.position - b.position;

/* ---------------------------- Post-it ---------------------------- */

interface NoteProps {
  task: Task;
  overlay?: boolean;
  onOpen?: (t: Task) => void;
  onAdvance?: (t: Task) => void;
  onComplete?: (t: Task) => void;
}

const NoteBody: React.FC<NoteProps> = ({ task, overlay, onOpen, onAdvance, onComplete }) => (
  <motion.div
    initial={false}
    animate={{ rotate: overlay ? 3 : tilt(task.id), scale: overlay ? 1.06 : 1 }}
    transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    onClick={() => onOpen?.(task)}
    className={`relative rounded-md p-3 pr-2 select-none ${COLOR_CLASS[task.color]} ${
      overlay ? 'shadow-2xl shadow-black/60 cursor-grabbing' : 'shadow-lg shadow-black/40 cursor-grab'
    }`}
  >
    <span className="pointer-events-none absolute right-0 top-0 h-4 w-4 rounded-bl-md bg-black/10" />
    <p className="pr-4 text-[14px] font-semibold leading-snug break-words">{task.title}</p>
    {task.note && <p className="mt-1 text-[12px] leading-snug opacity-75 line-clamp-3 break-words">{task.note}</p>}
    <div className="mt-2 flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1.5">
        {task.tag && (
          <span className="truncate rounded-full bg-black/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
            {task.tag}
          </span>
        )}
        {task.createdBy && (
          <span className="shrink-0 text-[10px] font-medium opacity-60">{task.createdBy.split(' ')[0]}</span>
        )}
      </div>
      {!overlay && (
        <div className="flex shrink-0 items-center gap-1">
          {task.status === 'todo' && (
            <button
              type="button"
              aria-label="Pasar a En curso"
              title="Pasar a En curso"
              onClick={(e) => { e.stopPropagation(); onAdvance?.(task); }}
              className="grid h-7 w-7 place-items-center rounded-full bg-black/10 hover:bg-black/20 active:scale-90 transition"
            >
              <ChevronRight size={15} />
            </button>
          )}
          <button
            type="button"
            aria-label="Completar"
            title="Completar (se elimina)"
            onClick={(e) => { e.stopPropagation(); onComplete?.(task); }}
            className="grid h-7 w-7 place-items-center rounded-full bg-black/10 hover:bg-black/25 active:scale-90 transition"
          >
            <Check size={15} />
          </button>
        </div>
      )}
    </div>
  </motion.div>
);

const SortableNote: React.FC<NoteProps> = (props) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.task.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, touchAction: 'manipulation' }}
      className={isDragging ? 'opacity-30' : ''}
      {...attributes}
      {...listeners}
    >
      <NoteBody {...props} />
    </div>
  );
};

/* ---------------------------- Columnas ---------------------------- */

const Column: React.FC<{
  id: TaskStatus;
  label: string;
  hint: string;
  icon: LucideIcon;
  tasks: Task[];
  noteProps: Omit<NoteProps, 'task'>;
}> = ({ id, label, hint, icon: Icon, tasks, noteProps }) => {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section
      ref={setNodeRef}
      className={`flex min-h-[220px] flex-col rounded-2xl border p-3 transition-colors ${
        isOver ? 'border-purple-500/60 bg-purple-500/10' : 'border-white/8 bg-white/[0.03]'
      }`}
    >
      <header className="mb-3 flex items-center gap-2 px-1">
        <Icon size={15} className="text-purple-400" />
        <h3 className="text-sm font-bold text-white">{label}</h3>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-mono text-zinc-300">{tasks.length}</span>
      </header>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-3">
          <AnimatePresence initial={false}>
            {tasks.map((t) => (
              <motion.div
                key={t.id}
                layout="position"
                initial={{ opacity: 0, y: -12, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: 'spring', stiffness: 350, damping: 26 }}
              >
                <SortableNote task={t} {...noteProps} />
              </motion.div>
            ))}
          </AnimatePresence>
          {tasks.length === 0 && (
            <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
              {hint}
              <br />
              Soltá un post-it acá
            </div>
          )}
        </div>
      </SortableContext>
    </section>
  );
};

const DoneZone: React.FC<{ active: boolean }> = ({ active }) => {
  const { setNodeRef, isOver } = useDroppable({ id: 'done' });
  return (
    <section
      ref={setNodeRef}
      className={`flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-4 text-center transition-all ${
        isOver
          ? 'scale-[1.02] border-emerald-400 bg-emerald-500/20 shadow-[0_0_40px_rgba(16,185,129,0.35)]'
          : active
            ? 'border-emerald-500/50 bg-emerald-500/5'
            : 'border-white/10 bg-white/[0.02]'
      }`}
    >
      <motion.div animate={isOver ? { scale: [1, 1.25, 1] } : { scale: 1 }} transition={{ repeat: isOver ? Infinity : 0, duration: 0.8 }}>
        <Check size={30} className={isOver || active ? 'text-emerald-400' : 'text-zinc-600'} />
      </motion.div>
      <h3 className="text-sm font-bold text-white">Hecho</h3>
      <p className="text-xs text-zinc-500">{isOver ? '¡Soltá para completar!' : 'Arrastrá acá lo terminado: se elimina'}</p>
    </section>
  );
};

/* ---------------------------- Confeti ---------------------------- */

interface Burst { id: number; x: number; y: number }
const CONFETTI = ['#fcd34d', '#f9a8d4', '#6ee7b7', '#7dd3fc', '#c4b5fd'];

const ConfettiBurst: React.FC<{ burst: Burst }> = ({ burst }) => (
  <div className="pointer-events-none fixed z-[100]" style={{ left: burst.x, top: burst.y }}>
    {Array.from({ length: 20 }).map((_, i) => {
      const angle = (i / 20) * Math.PI * 2 + (i % 2) * 0.3;
      const dist = 70 + (i % 5) * 22;
      return (
        <motion.span
          key={i}
          className="absolute h-2 w-2 rounded-[2px]"
          style={{ background: CONFETTI[i % CONFETTI.length] }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 }}
          animate={{
            x: Math.cos(angle) * dist,
            y: Math.sin(angle) * dist + 40,
            opacity: 0,
            rotate: 360 + i * 30,
            scale: 0.4,
          }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
        />
      );
    })}
  </div>
);

/* ---------------------------- Editor ---------------------------- */

const EditModal: React.FC<{
  task: Task;
  onClose: () => void;
  onSave: (id: string, patch: Partial<Task>) => void;
  onComplete: (t: Task) => void;
}> = ({ task, onClose, onSave, onComplete }) => {
  const [title, setTitle] = useState(task.title);
  const [note, setNote] = useState(task.note ?? '');
  const [tag, setTag] = useState(task.tag ?? '');
  const [color, setColor] = useState<TaskColor>(task.color);
  const save = () => {
    if (!title.trim()) return;
    onSave(task.id, { title: title.trim(), note: note.trim(), tag: tag.trim(), color });
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <motion.div
        initial={{ y: 40, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', damping: 26, stiffness: 300 }}
        className="relative w-full max-w-md rounded-t-3xl border border-white/10 bg-[#0d0d12] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-white"><StickyNote size={16} className="text-purple-400" />Editar tarea</h3>
          <button onClick={onClose} className="rounded-full bg-white/5 p-1.5 text-zinc-400 hover:text-white" aria-label="Cerrar"><X size={16} /></button>
        </div>
        <div className="space-y-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-purple-500/60" />
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Detalle (opcional)" className="w-full resize-none rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-purple-500/60" />
          <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Etiqueta: cliente, idea, bug… (opcional)" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-purple-500/60" />
          <div className="flex items-center gap-2">
            {TASK_COLORS.map((c) => (
              <button key={c} type="button" aria-label={c} onClick={() => setColor(c)} className={`h-7 w-7 rounded-full ${DOT_CLASS[c]} transition ${color === c ? 'scale-110 ring-2 ring-white' : 'opacity-70 hover:opacity-100'}`} />
            ))}
          </div>
        </div>
        <div className="mt-5 flex items-center justify-between gap-2">
          <button onClick={() => { onComplete(task); onClose(); }} className="flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/25"><Check size={15} />Completar</button>
          <button onClick={save} className="rounded-xl bg-purple-500 px-5 py-2 text-sm font-bold text-white hover:bg-purple-400 disabled:opacity-40" disabled={!title.trim()}>Guardar</button>
        </div>
      </motion.div>
    </div>
  );
};

/* ---------------------------- Tab ---------------------------- */

const TasksTab: React.FC = () => {
  const { user, profile } = useAuth();
  const author = profile?.full_name || user?.email?.split('@')[0] || undefined;

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [draftColor, setDraftColor] = useState<TaskColor>('yellow');
  const [editing, setEditing] = useState<Task | null>(null);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [undo, setUndo] = useState<Task | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    try { setShowTutorial(localStorage.getItem(TUTORIAL_KEY) !== '1'); } catch { setShowTutorial(true); }
  }, []);
  const dismissTutorial = () => {
    setShowTutorial(false);
    try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch { /* ignore */ }
  };

  const load = useCallback(async () => {
    try {
      setTasks(await getTasks());
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'No se pudieron cargar las tareas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return subscribeTasks(() => { if (!draggingRef.current) void load(); });
  }, [load]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
  );

  const columns = useMemo(() => {
    const sorted = [...tasks].sort(byPosition);
    return { todo: sorted.filter((t) => t.status === 'todo'), doing: sorted.filter((t) => t.status === 'doing') };
  }, [tasks]);

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) ?? null : null;

  const fail = (e: any) => setError(e?.message || 'Error al guardar');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    const min = columns.todo[0]?.position ?? 1;
    setDraft('');
    try {
      const created = await addTask({ title, color: draftColor, createdBy: author }, min - 1);
      setTasks((prev) => (prev.some((t) => t.id === created.id) ? prev : [...prev, created]));
    } catch (err) { fail(err); }
  };

  const spawnBurst = (x: number, y: number) => {
    const id = Date.now() + Math.random();
    setBursts((b) => [...b, { id, x, y }]);
    setTimeout(() => setBursts((b) => b.filter((i) => i.id !== id)), 1000);
  };

  const complete = async (task: Task, at?: { x: number; y: number }) => {
    spawnBurst(at?.x ?? window.innerWidth / 2, at?.y ?? window.innerHeight / 2);
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    setUndo(task);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 6000);
    try { await deleteTask(task.id); } catch (err) { fail(err); void load(); }
  };

  const handleUndo = async () => {
    if (!undo) return;
    const t = undo;
    setUndo(null);
    setTasks((prev) => [...prev, t]);
    try { await restoreTask(t); } catch (err) { fail(err); void load(); }
  };

  const advance = (task: Task) => {
    const last = columns.doing[columns.doing.length - 1]?.position ?? 0;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: 'doing', position: last + 1 } : t)));
    updateTask(task.id, { status: 'doing', position: last + 1 }).catch((err) => { fail(err); void load(); });
  };

  const saveEdit = (id: string, patch: Partial<Task>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    updateTask(id, patch).catch((err) => { fail(err); void load(); });
  };

  const statusOf = (id: string): TaskStatus | 'done' | null => {
    if (id === 'done') return 'done';
    if (id === 'todo' || id === 'doing') return id;
    return tasks.find((t) => t.id === id)?.status ?? null;
  };

  const onDragStart = (e: DragStartEvent) => {
    draggingRef.current = true;
    setActiveId(String(e.active.id));
  };

  const onDragOver = (e: DragOverEvent) => {
    const { active, over } = e;
    if (!over) return;
    const from = statusOf(String(active.id));
    const to = statusOf(String(over.id));
    if (!from || !to || to === 'done' || from === 'done' || from === to) return;
    const overTask = tasks.find((t) => t.id === over.id);
    const colEnd = (columns[to][columns[to].length - 1]?.position ?? 0) + 1;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === active.id ? { ...t, status: to, position: overTask ? overTask.position - 0.0001 : colEnd } : t,
      ),
    );
  };

  const onDragEnd = (e: DragEndEvent) => {
    draggingRef.current = false;
    setActiveId(null);
    const { active, over } = e;
    if (!over) { void load(); return; }
    const task = tasks.find((t) => t.id === active.id);
    if (!task) return;

    if (over.id === 'done') {
      const r = over.rect;
      void complete(task, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      return;
    }

    let list = [...columns[task.status]];
    const oldIdx = list.findIndex((t) => t.id === task.id);
    const overIdx = list.findIndex((t) => t.id === over.id);
    if (overIdx >= 0 && overIdx !== oldIdx) list = arrayMove(list, oldIdx, overIdx);
    else if (overIdx < 0) list = [...list.filter((t) => t.id !== task.id), task]; // soltó en la columna: al final
    const idx = list.findIndex((t) => t.id === task.id);
    const prev = list[idx - 1]?.position;
    const next = list[idx + 1]?.position;
    const position = prev === undefined ? (next === undefined ? 0 : next - 1) : next === undefined ? prev + 1 : (prev + next) / 2;

    setTasks((all) => all.map((t) => (t.id === task.id ? { ...t, position } : t)));
    updateTask(task.id, { status: task.status, position }).catch((err) => { fail(err); void load(); });
  };

  const onDragCancel = () => {
    draggingRef.current = false;
    setActiveId(null);
    void load();
  };

  const noteProps = { onOpen: setEditing, onAdvance: advance, onComplete: (t: Task) => void complete(t) };
  const total = tasks.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-white">
            <StickyNote size={20} className="text-purple-400" />
            Tareas
            <span className="rounded-full border border-purple-500/20 bg-purple-500/10 px-2 py-0.5 font-mono text-xs text-purple-400">{total} abiertas</span>
          </h2>
          <p className="text-xs text-zinc-400">Tablero compartido. Anotá desde el celular, ejecutá desde la compu.</p>
        </div>
      </div>

      <AnimatePresence>
        {showTutorial && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            className="relative rounded-2xl border border-purple-500/25 bg-purple-500/[0.07] p-4"
          >
            <button onClick={dismissTutorial} aria-label="Cerrar guía" className="absolute right-3 top-3 rounded-full p-1 text-zinc-400 hover:text-white"><X size={14} /></button>
            <p className="mb-2 flex items-center gap-2 text-sm font-bold text-white"><Sparkles size={15} className="text-purple-400" />Cómo funciona</p>
            <ol className="grid gap-2 text-xs text-zinc-300 sm:grid-cols-3">
              <li className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-purple-500 text-[11px] font-bold text-white">1</span>Escribí arriba y apretá Enter: nace un post-it en Pendiente.</li>
              <li className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-purple-500 text-[11px] font-bold text-white">2</span><span>Arrastralo a <b>En curso</b> (en el celu, mantené apretado un instante) o usá la flechita ›.</span></li>
              <li className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-purple-500 text-[11px] font-bold text-white">3</span><span>Soltalo en <b>Hecho</b> o tocá ✓: se elimina. Tenés 6 segundos para deshacer.</span></li>
            </ol>
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2.5">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Anotá algo: reporte, idea, comentario…"
          enterKeyHint="send"
          className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm text-white placeholder-zinc-500 outline-none"
        />
        <div className="flex items-center gap-1.5">
          {TASK_COLORS.map((c) => (
            <button key={c} type="button" aria-label={c} onClick={() => setDraftColor(c)} className={`h-5 w-5 rounded-full ${DOT_CLASS[c]} transition ${draftColor === c ? 'scale-125 ring-2 ring-white' : 'opacity-60 hover:opacity-100'}`} />
          ))}
        </div>
        <button type="submit" disabled={!draft.trim()} className="flex items-center gap-1.5 rounded-xl bg-purple-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-purple-400 active:scale-95 disabled:opacity-40">
          <Plus size={16} />Agregar
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</div>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-zinc-500">Cargando tablero…</div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
        >
          <div className="grid gap-4 md:grid-cols-3">
            {COLUMNS.map((c) => (
              <Column key={c.id} {...c} tasks={columns[c.id]} noteProps={noteProps} />
            ))}
            <DoneZone active={!!activeId} />
          </div>
          <DragOverlay dropAnimation={{ duration: 200 }}>
            {activeTask ? <NoteBody task={activeTask} overlay /> : null}
          </DragOverlay>
        </DndContext>
      )}

      {!loading && total === 0 && (
        <p className="flex items-center justify-center gap-2 text-center text-xs text-zinc-500">
          <Hand size={14} />Tablero limpio. Cargá la primera tarea arriba.
        </p>
      )}

      {bursts.map((b) => <ConfettiBurst key={b.id} burst={b} />)}

      <AnimatePresence>
        {undo && (
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            className="fixed bottom-24 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-white/10 bg-[#15151c] px-4 py-2.5 text-sm text-white shadow-2xl md:bottom-8"
          >
            <Trash2 size={15} className="text-emerald-400" />
            <span className="max-w-[40vw] truncate">Completada: {undo.title}</span>
            <button onClick={handleUndo} className="font-bold text-purple-400 hover:text-purple-300">Deshacer</button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editing && (
          <EditModal
            key={editing.id}
            task={editing}
            onClose={() => setEditing(null)}
            onSave={saveEdit}
            onComplete={(t) => void complete(t)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default TasksTab;
