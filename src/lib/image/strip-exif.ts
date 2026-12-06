export type ImagePrepErrorCode =
  | "unsupported_file"
  | "file_too_large"
  | "decode_failed";

export interface PreparedLeafImage {
  previewDataUrl: string;
  imageBase64: string;
  mimeType: "image/jpeg";
  width: number;
  height: number;
  fileSizeBytes: number;
  originalName: string;
}

const ACCEPTED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const MAX_RAW_FILE_BYTES = 12 * 1024 * 1024; // 12 MB pre-resize
const MAX_OUTPUT_BASE64_BYTES = 2.5 * 1024 * 1024; // 2.5 MB post-resize
const MAX_DIMENSION_PX = 1024;

export class ImagePrepError extends Error {
  readonly code: ImagePrepErrorCode;
  constructor(code: ImagePrepErrorCode) {
    super(code);
    this.code = code;
  }
}

/**
 * Validates file type/size, resizes down to max 1024px, and re-encodes via canvas
 * to strip all EXIF metadata (location, device IDs, timestamps) before upload.
 */
export async function prepareLeafImageForUpload(
  file: File
): Promise<PreparedLeafImage> {
  if (!ACCEPTED_TYPES.has(file.type)) {
    throw new ImagePrepError("unsupported_file");
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new ImagePrepError("file_too_large");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new ImagePrepError("decode_failed"));
      el.src = objectUrl;
    });

    const scale = Math.min(
      1,
      MAX_DIMENSION_PX / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
    );
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new ImagePrepError("decode_failed");
    }

    // Redrawing onto HTMLCanvas strips all EXIF chunks automatically
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const previewDataUrl = canvas.toDataURL("image/jpeg", 0.85);
    const commaIdx = previewDataUrl.indexOf(",");
    const imageBase64 =
      commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : previewDataUrl;

    const estimatedBytes = Math.ceil((imageBase64.length * 3) / 4);
    if (estimatedBytes > MAX_OUTPUT_BASE64_BYTES) {
      throw new ImagePrepError("file_too_large");
    }

    return {
      previewDataUrl,
      imageBase64,
      mimeType: "image/jpeg",
      width,
      height,
      fileSizeBytes: estimatedBytes,
      originalName: file.name,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
