import { environment } from '../../../environments/environment';

const bucket = 'cyberacademy-profile-photos';
const versionPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxBytes = 128 * 1024;
export interface ProfilePhotoTicket { version: string; uploadUrl: string; }

export function verifiedUploadUrl(ticket: ProfilePhotoTicket): string {
  const url = new URL(ticket.uploadUrl);
  const expected = '/storage/v1/object/upload/sign/' + bucket + '/staging/' + ticket.version + '.jpg';
  if (!versionPattern.test(ticket.version) || url.origin !== environment.profileStorageOrigin ||
      url.username || url.password || url.pathname !== expected || !url.searchParams.get('token') || url.hash) {
    throw new Error('No se pudo verificar el enlace de subida.');
  }
  return url.href;
}

export async function prepareProfileThumbnail(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png'].includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
    throw new Error('Elige una imagen JPG o PNG de hasta 2 MB.');
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context || image.width > 6000 || image.height > 6000 || image.width * image.height > 16_000_000) {
      throw new Error('La foto no tiene un tamaño compatible.');
    }
    const edge = Math.min(image.width, image.height);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 256, 256);
    context.drawImage(image, (image.width - edge) / 2, (image.height - edge) / 2, edge, edge, 0, 0, 256, 256);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.89));
    if (!blob || blob.type !== 'image/jpeg' || blob.size > maxBytes) throw new Error('No se pudo preparar la foto.');
    return blob;
  } finally { image.close(); }
}
