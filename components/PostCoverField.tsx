import React, { useRef, useState } from "react";
import { Crop, ImagePlus, Trash2 } from "lucide-react";
import { fitPostCover } from "../helpers/fitPostCover";
import { POST_COVER_HEIGHT, POST_COVER_WIDTH, STORE_FILE_FOLDER } from "../helpers/storePosts";
import { uploadFileToR2 } from "../helpers/useR2Upload";
import { Button } from "./Button";
import { ImageCropDialog } from "./ImageCropDialog";
import styles from "./PostCoverField.module.css";

const MAX_SOURCE_MB = 15;
/** Below this the picture looks blurred on a large card. */
const SMALL_WIDTH = 640;

export type PostCover = { url: string; key: string };

/** The thumbnail of a post: pick a picture, crop it to 16:9, and it is resized and uploaded. */
export const PostCoverField = ({
  cover,
  disabled,
  onChange,
  onUploadingChange,
}: {
  cover: PostCover | null;
  disabled: boolean;
  onChange: (cover: PostCover | null) => void;
  onUploadingChange: (uploading: boolean) => void;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<{ url: string; name: string } | null>(null);
  const [cropping, setCropping] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const uploading = progress !== null;
  const off = disabled || uploading;

  const pick = (file: File | undefined) => {
    if (!file || off) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setMessage({ text: "Choose a JPG, PNG or WebP image.", error: true });
      return;
    }
    if (file.size > MAX_SOURCE_MB * 1024 * 1024) {
      setMessage({ text: `Choose an image of up to ${MAX_SOURCE_MB} MB.`, error: true });
      return;
    }
    setMessage(null);
    if (source) URL.revokeObjectURL(source.url);
    setSource({ url: URL.createObjectURL(file), name: file.name });
    setCropping(true);
  };

  const upload = async (cropped: Blob) => {
    if (!source) return;
    setProgress(0);
    onUploadingChange(true);
    try {
      const { file, width } = await fitPostCover(cropped, source.name);
      const { url, key } = await uploadFileToR2(file, STORE_FILE_FOLDER, file.name, setProgress);
      onChange({ url, key });
      setMessage(width < SMALL_WIDTH ? { text: "This picture is small and may look blurred on large screens.", error: false } : null);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "The image did not upload. Try again.", error: true });
    } finally {
      setProgress(null);
      onUploadingChange(false);
    }
  };

  return (
    <div className={styles.field}>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        aria-label="Choose a thumbnail"
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {cover ? (
        <img src={cover.url} alt="" className={styles.image} />
      ) : (
        <button
          type="button"
          className={styles.drop}
          data-dragging={dragging}
          disabled={off}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            pick(event.dataTransfer.files?.[0]);
          }}
        >
          <ImagePlus size={28} aria-hidden="true" />
          <span className={styles.dropTitle}>Add a thumbnail</span>
          <span>
            {POST_COVER_WIDTH} x {POST_COVER_HEIGHT} pixels works best (16:9)
          </span>
        </button>
      )}
      <p className={styles.message} role="status" data-error={message?.error}>
        {uploading ? `Uploading ${Math.round(progress)}%` : message?.text}
      </p>
      {cover && !disabled && (
        <div className={styles.actions}>
          <Button type="button" size="sm" variant="outline" disabled={off} onClick={() => inputRef.current?.click()}>
            <ImagePlus size={16} aria-hidden="true" /> Replace
          </Button>
          {source && (
            <Button type="button" size="sm" variant="outline" disabled={off} onClick={() => setCropping(true)}>
              <Crop size={16} aria-hidden="true" /> Crop again
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={off}
            onClick={() => {
              setMessage(null);
              onChange(null);
            }}
          >
            <Trash2 size={16} aria-hidden="true" /> Remove
          </Button>
        </div>
      )}
      <ImageCropDialog
        open={cropping}
        onClose={() => setCropping(false)}
        imageSrc={source?.url ?? ""}
        aspect={POST_COVER_WIDTH / POST_COVER_HEIGHT}
        cropShape="rect"
        onCropConfirm={(blob) => void upload(blob)}
      />
    </div>
  );
};