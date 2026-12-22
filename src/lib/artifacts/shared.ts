/** Shared limits and display types; this module contains no credentials or storage client. */
export const MAX_FILE_BYTES = 16 * 1024 * 1024;
export const MAX_MARKDOWN_BYTES = 256 * 1024;
export const MAX_TURN_ATTACHMENTS = 4;
/** Files a user may attach across one conversation. */
export const MAX_CONVERSATION_FILES = 20;
/** Files mounted under /files in every conversation: the owner's newest uploads, attached ones first. */
export const MAX_MOUNTED_FILES = 50;
export const MAX_PDF_PAGES = 100;
/** Scans go through one model call capped at 8,192 output tokens, which fits only a few dense pages. */
export const MAX_SCANNED_PDF_PAGES = 10;
export const ARTIFACT_ACCEPT = '.md,.txt,.csv,.json,.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp,.gif';

export type ArtifactRef = { id: string; name: string; mimeType: string; size: number; revision: number };
/** What a turn tells the agent about /files: files new or changed since it last saw them, files gone, and the ones attached to this message. */
export type FilesContext = { files: ArtifactRef[]; removed: string[]; attached: ArtifactRef[] };
export type MountedArtifact = ArtifactRef & { markdownKey: string };
export const artifactPath = (id: string) => `/files/${id}.md`;
export class ArtifactError extends Error {}

const EXTENSIONS = new Set(ARTIFACT_ACCEPT.split(',').map(value => value.slice(1)));
export function fileExtension(name: string) { return name.split('.').at(-1)?.toLowerCase() ?? ''; }
export function uploadError(file: { name: string; size: number }): string | null {
  if (!file.name.trim() || file.name.length > 180 || /[\x00-\x1f/\\]/.test(file.name)) return 'Use a filename of 1–180 characters without slashes.';
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_FILE_BYTES) return 'Files must be nonempty and at most 16 MB.';
  if (!EXTENSIONS.has(fileExtension(file.name))) return 'Supported: PDF, DOCX, XLSX, Markdown, text, CSV, JSON and images.';
  return null;
}
export function fileSize(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
