// Ligações tardias que quebram ciclos entre módulos: o app.js regista aqui o que as páginas chamam (go).

export let go = null;
export function bindHooks(hooks) {
  go = hooks.go;
}
