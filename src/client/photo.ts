const PHOTO_MAX_SIDE = 2000;

// Photo d'un téléphone (souvent 5 à 12 Mo) réduite avant l'envoi : 2000 px au plus en JPEG, qualité baissée jusqu'à
// passer sous la taille acceptée par l'API. null : image illisible ou trop lourde même réduite.
export async function shrinkPhoto(file: File, maxBytes: number): Promise<File | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) return null;
  // Fond blanc : la transparence d'un PNG deviendrait noire en JPEG.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.75, 0.6, 0.45]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= maxBytes) return new File([blob], "photo.jpg", { type: "image/jpeg" });
  }
  return null;
}
