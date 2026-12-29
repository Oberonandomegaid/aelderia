// Turns a photo or picture someone picks into a small one that is saved inside their own record, so it follows
// the same rules as the rest of that record (who can see it, which devices it reaches) and needs no file store.

const EDGES = [640, 520, 420, 320]; // longest side to try, largest first
const MAX_CHARS = 120000; // about 90 KB: the picture travels with every save

const PICTURE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

// A saved picture, or '' if it is missing or isn't one of ours. A record can come from another player, so anything
// else (a web address, for example) is never put on the page.
export const savedPicture = (v) => (typeof v === 'string' && v.length <= MAX_CHARS && PICTURE.test(v) ? v : '');

export async function shrinkPicture(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error('That picture couldn’t be opened. Try a photo, or a JPEG or PNG picture.');
    });
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d');
    for (const edge of EDGES) {
      const k = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      // JPEG has no see-through parts, so they get the parchment colour instead of black.
      g.fillStyle = '#e9dcbc';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.85, 0.75, 0.6]) {
        const out = canvas.toDataURL('image/jpeg', quality);
        if (out.length <= MAX_CHARS) return out;
      }
    }
    throw new Error('That picture is too detailed to save. Try a different one.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
