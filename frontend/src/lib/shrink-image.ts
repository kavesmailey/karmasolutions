const MAX_SIDE = 2000
const QUALITY = 0.8

// Makes a photo smaller in the browser. PDFs, and images that would not get
// smaller (or cannot be read), are returned unchanged.
export async function shrinkImage(file: File): Promise<File> {
  if (file.type !== "image/jpeg" && file.type !== "image/png") {
    return file
  }

  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)

    const context = canvas.getContext("2d")
    if (!context) {
      return file
    }
    // transparent PNG areas would turn black in JPEG
    context.fillStyle = "#fff"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", QUALITY),
    )
    if (!blob || blob.size >= file.size) {
      return file
    }
    return new File([blob], "document.jpg", { type: "image/jpeg" })
  } catch {
    return file
  }
}
