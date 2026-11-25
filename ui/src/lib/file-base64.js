export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error('A leitura do ficheiro foi cancelada.'));
    reader.readAsDataURL(file);
  });
}
