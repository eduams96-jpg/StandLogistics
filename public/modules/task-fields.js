export const taskDue = (task) => task.due ?? task.dueDate ?? '';
export const taskState = (task) =>
  task.state || (task.done || task.status === 'Concluída' ? 'Concluído' : 'Por fazer');
