export function guardFormSave(form, toast) {
  if (!form || typeof form.onsubmit !== 'function') return;
  const submit = form.onsubmit;
  let saving = false;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    saving = true;
    const buttons = [...form.querySelectorAll('button')].map((button) => ({
      button,
      disabled: button.disabled,
    }));
    for (const { button } of buttons) button.disabled = true;
    try {
      await submit.call(form, event);
    } catch (error) {
      toast('Não foi possível guardar: ' + error.message);
    } finally {
      saving = false;
      for (const { button, disabled } of buttons) button.disabled = disabled;
    }
  };
}
