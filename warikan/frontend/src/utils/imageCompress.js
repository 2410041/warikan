/**
 * アップロード前の画像圧縮 (canvas利用)
 * 長辺1600pxに縮小し JPEG(q=0.8) に変換する。
 * 失敗した場合は元ファイルをそのまま返す。
 */

const MAX_EDGE = 1600;
const QUALITY = 0.8;

export async function compressImage(file) {
  try {
    const bitmap = await createImageBitmap(file);
    let { width, height } = bitmap;

    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    width = Math.round(width * scale);
    height = Math.round(height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', QUALITY)
    );
    if (!blob) return file;

    // 圧縮の意味がない場合は元ファイル
    if (blob.size >= file.size && file.type === 'image/jpeg') return file;

    return new File([blob], 'receipt.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
