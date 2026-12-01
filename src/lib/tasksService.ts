import { supabase, getSupabase } from './supabaseClient';

export type TaskStatus = 'todo' | 'doing';
export type TaskColor = 'yellow' | 'pink' | 'mint' | 'sky' | 'violet';

export interface Task {
  id: string;
  title: string;
  note?: string;
  status: TaskStatus;
  color: TaskColor;
  tag?: string;
  position: number;
  createdBy?: string;
  createdAt: string;
}

export const TASK_COLORS: TaskColor[] = ['yellow', 'pink', 'mint', 'sky', 'violet'];

const fromRow = (r: any): Task => ({
  id: r.id,
  title: r.title,
  note: r.note ?? undefined,
  status: r.status,
  color: r.color,
  tag: r.tag ?? undefined,
  position: Number(r.position) || 0,
  createdBy: r.created_by ?? undefined,
  createdAt: r.created_at,
});

const toRow = (t: Partial<Task>) => {
  const r: Record<string, unknown> = {};
  if (t.id !== undefined) r.id = t.id;
  if (t.title !== undefined) r.title = t.title;
  if (t.note !== undefined) r.note = t.note || null;
  if (t.status !== undefined) r.status = t.status;
  if (t.color !== undefined) r.color = t.color;
  if (t.tag !== undefined) r.tag = t.tag || null;
  if (t.position !== undefined) r.position = t.position;
  if (t.createdBy !== undefined) r.created_by = t.createdBy;
  if (t.createdAt !== undefined) r.created_at = t.createdAt;
  return r;
};

export const getTasks = async (): Promise<Task[]> => {
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .order('position', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(fromRow);
};

export const addTask = async (
  input: Pick<Task, 'title' | 'color'> & Partial<Pick<Task, 'note' | 'tag' | 'createdBy'>>,
  position: number,
): Promise<Task> => {
  const { data, error } = await supabase
    .from('tasks')
    .insert(toRow({ ...input, status: 'todo', position }))
    .select()
    .single();
  if (error) throw error;
  return fromRow(data);
};

export const updateTask = async (id: string, patch: Partial<Task>): Promise<void> => {
  const { error } = await supabase.from('tasks').update(toRow(patch)).eq('id', id);
  if (error) throw error;
};

/** Completar = borrar de verdad. */
export const deleteTask = async (id: string): Promise<void> => {
  const { error } = await supabase.from('tasks').delete().eq('id', id);
  if (error) throw error;
};

/** Deshacer: reinserta la tarea con el mismo id. */
export const restoreTask = async (task: Task): Promise<void> => {
  const { error } = await supabase.from('tasks').insert(toRow(task));
  if (error) throw error;
};

export const subscribeTasks = (onChange: () => void): (() => void) => {
  const sb = getSupabase();
  const channel = sb
    .channel('tasks-board')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => onChange())
    .subscribe();
  return () => { void sb.removeChannel(channel); };
};
