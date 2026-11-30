import multer from "multer";
import path from "path";
import fs from "fs";
import { v4 as uuidv4 } from "uuid";
import ApiError from "../utils/ApiError.js";

// Root upload directory
const rootUploadDir = path.resolve(process.cwd(), "uploads");

// Ensure root and sub-directories exist
const subDirs = ["students", "logos", "documents", "general"];
if (!fs.existsSync(rootUploadDir)) {
  fs.mkdirSync(rootUploadDir, { recursive: true });
}
for (const sub of subDirs) {
  const dirPath = path.resolve(rootUploadDir, sub);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

// Allowed MIME types & extensions
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"]);

/**
 * File filter checking both extension and declared MIME type.
 */
function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype.toLowerCase();

  if (ALLOWED_EXTENSIONS.has(ext) && ALLOWED_MIME_TYPES.has(mime)) {
    cb(null, true);
  } else {
    cb(
      ApiError.badRequest(
        `Invalid file format '${file.mimetype}'. Only JPG, JPEG, PNG, WEBP, and PDF files under 2MB are permitted.`
      ),
      false
    );
  }
}

/**
 * Factory creating multer uploader for a designated folder under uploads/<type>/.
 * Uses random UUID filenames and enforces 2MB limit.
 */
export function createUploadMiddleware(type = "general") {
  const targetDir = path.resolve(rootUploadDir, type);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, targetDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${type}-${uuidv4()}${ext}`);
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: 2 * 1024 * 1024, // 2MB max
    },
    fileFilter,
  });
}

/**
 * Validates actual file magic numbers (signatures) on disk to prevent malicious files
 * masquerading under safe extensions (e.g., shell script disguised as image.png).
 */
export function validateRealFileType(req, res, next) {
  if (!req.file) return next();

  // If stored in memory (e.g. CSV)
  if (req.file.buffer) {
    const isBinary = req.file.buffer.includes(0x00);
    if (isBinary) {
      return next(ApiError.badRequest("Invalid file content. Binary or executable data detected in CSV."));
    }
    return next();
  }

  // If saved on disk, inspect first 16 bytes
  const filePath = req.file.path;
  if (!filePath || !fs.existsSync(filePath)) return next();

  try {
    const buffer = Buffer.alloc(16);
    const fd = fs.openSync(filePath, "r");
    fs.readSync(fd, buffer, 0, 16, 0);
    fs.closeSync(fd);

    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isWebp =
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50;
    const isPdf = buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46; // %PDF

    if (!isJpeg && !isPng && !isWebp && !isPdf) {
      // Discard invalid file
      try {
        fs.unlinkSync(filePath);
      } catch {}
      return next(
        ApiError.badRequest("File signature verification failed. Real file type does not match permitted formats.")
      );
    }

    next();
  } catch (err) {
    next(err);
  }
}

// Specific upload middlewares
export const uploadStudentPhoto = createUploadMiddleware("students");
export const uploadLogo = createUploadMiddleware("logos");
export const uploadDocument = createUploadMiddleware("documents");
export const upload = createUploadMiddleware("general");

// CSV Bulk Import Storage (in-memory buffer, max 2MB)
export const uploadCsv = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024, // 2MB max
  },
  fileFilter: (req, file, cb) => {
    const isCsvMime = [
      "text/csv",
      "application/csv",
      "text/x-csv",
      "application/vnd.ms-excel",
      "text/plain",
    ].includes(file.mimetype);
    const hasCsvExt = file.originalname.toLowerCase().endsWith(".csv");

    if (isCsvMime || hasCsvExt) {
      cb(null, true);
    } else {
      cb(ApiError.badRequest("Invalid file type. Please upload a valid CSV file (max 2MB)."), false);
    }
  },
});

export default upload;
