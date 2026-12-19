import { imageURL } from '../js/store.js';

export async function localThumbnail(file, maxDimension = 640) {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    throw new Error('Selecione PNG, JPEG, WebP, AVIF ou GIF de até 15 MB.');
  }
  const objectURL = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectURL;
    await image.decode();
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    let src = canvas.toDataURL('image/webp', .68);
    while (src.startsWith('data:image/webp;') && !imageURL(src) && canvas.width > 1 && canvas.height > 1) {
      canvas.width = Math.max(1, Math.floor(canvas.width * .8));
      canvas.height = Math.max(1, Math.floor(canvas.height * .8));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      src = canvas.toDataURL('image/webp', .68);
    }
    if (!src.startsWith('data:image/webp;') || !imageURL(src)) throw new Error('A imagem não pôde ser reduzida. Escolha outra ou informe uma URL.');
    return { src };
  } finally {
    URL.revokeObjectURL(objectURL);
  }
}
