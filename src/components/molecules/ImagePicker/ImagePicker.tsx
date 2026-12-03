import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import Button from '@/components/atoms/Button/Button';
import Input from '@/components/atoms/Input/Input';

import styles from './ImagePicker.module.css';

const ACCEPTED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
];
const MAX_FILE_BYTES = 4 * 1024 * 1024;

function toImageUrl(value: string): string {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : '';
  } catch {
    return '';
  }
}

interface ImagePickerProps {
  imageOptions?: string[];
  initialValue?: string;
}

export default function ImagePicker({
  imageOptions,
  initialValue,
}: ImagePickerProps) {
  const [selectedImage, setSelectedImage] = useState<string>(
    initialValue ?? '',
  );

  // Which choice is saved: the URL (typed or a thumbnail) or the uploaded file
  const [source, setSource] = useState<'url' | 'file'>('url');

  // The URL previewed as a tile: the recipe's current image, then whatever URL
  // was last entered. Only updated on blur so typing doesn't load every
  // half-typed URL.
  const [previewedUrl, setPreviewedUrl] = useState(initialValue ?? '');
  const [failedUrl, setFailedUrl] = useState('');
  const showUrlTile =
    !!previewedUrl &&
    previewedUrl !== failedUrl &&
    !imageOptions?.includes(previewedUrl);
  const urlSelected = source === 'url' && selectedImage === previewedUrl;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');

  // Release the object URL when it's replaced or the component unmounts
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const clearFile = () => {
    if (fileInputRef.current) fileInputRef.current.value = '';
    setPreviewUrl(null);
    setFileName('');
    setSource('url');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setFileError('');
    if (!file) {
      clearFile();
      return;
    }
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setFileError('Choose a JPEG, PNG, WebP, GIF, or AVIF image.');
      clearFile();
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileError('Image must be 4 MB or smaller.');
      clearFile();
      return;
    }
    setPreviewUrl(URL.createObjectURL(file));
    setFileName(file.name);
    setSource('file');
  };

  return (
    <div
      className={styles.container}
      role="group"
      aria-labelledby="image-heading"
    >
      <h3 id="image-heading">Image</h3>
      <Input
        label="Image URL"
        name="imageUrl"
        id="imageUrl"
        type="url"
        // The URL is kept in state so it returns when the upload is unselected
        value={source === 'file' ? '' : (selectedImage ?? '')}
        placeholder={source === 'file' ? 'Using the uploaded image' : undefined}
        fullWidth
        onChange={(e) => {
          setSelectedImage(e.target.value);
          setSource('url');
        }}
        onBlur={(e) => {
          // While the upload is selected the field is blank, so leave the tile
          if (source !== 'url' || imageOptions?.length) return;
          setPreviewedUrl(toImageUrl(e.target.value));
        }}
        readOnly={!!imageOptions?.length}
      />
      {showUrlTile && (
        <div className={styles.singleTileWrapper}>
          <button
            className={`${styles.imageContainer} ${styles.singleTile} ${urlSelected ? styles.selected : ''}`}
            onClick={() => {
              setSource('url');
              setSelectedImage(previewedUrl);
            }}
            aria-pressed={urlSelected}
            type="button"
          >
            <Image
              src={previewedUrl}
              alt={
                previewedUrl === initialValue
                  ? 'Current Image'
                  : 'Image from URL'
              }
              fill
              sizes="200px"
              className={styles.image}
              onError={() => setFailedUrl(previewedUrl)}
              unoptimized
            />
          </button>
          <span className={styles.caption}>
            {previewedUrl === initialValue ? 'Current Image' : 'Image from URL'}
          </span>
        </div>
      )}
      <input type="hidden" name="imageSource" value={source} />
      {!!imageOptions?.length && (
        <div className={styles.imageOptions}>
          {imageOptions.map((url, index) => (
            <button
              key={url}
              className={`${styles.imageContainer} ${source === 'url' && selectedImage === url ? styles.selected : ''}`}
              onClick={() => {
                // The chosen upload is kept, just not selected
                setSource('url');
                setSelectedImage(url);
              }}
              aria-pressed={source === 'url' && selectedImage === url}
              type="button"
            >
              <Image
                src={url}
                alt={`Recipe Image ${index}`}
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 200px"
                className={styles.image}
                unoptimized
              />
            </button>
          ))}
        </div>
      )}
      <div className={styles.upload}>
        <input
          ref={fileInputRef}
          name="imageFile"
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          onChange={handleFileChange}
          // Disabled inputs are left out of the form data, so a kept upload
          // isn't sent unless it's the selected source. The File stays on the
          // input and returns when the upload is selected again.
          disabled={source !== 'file' && !!previewUrl}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="image-file-input"
        />
        <div className={styles.uploadRow}>
          <Button
            variant="secondary"
            onClick={() => {
              // A disabled input ignores click(), so enable it first
              flushSync(() => {
                if (previewUrl) setSource('file');
              });
              fileInputRef.current?.click();
            }}
            aria-describedby={
              fileError ? 'imageFile-hint imageFile-error' : 'imageFile-hint'
            }
          >
            Upload Image
          </Button>
          {fileName && <span className={styles.fileName}>{fileName}</span>}
          {previewUrl && (
            <Button variant="secondary" size="small" onClick={clearFile}>
              Remove Upload
            </Button>
          )}
        </div>
        <p id="imageFile-hint" className={styles.hint}>
          JPEG, PNG, WebP, GIF, or AVIF, up to 4 MB
        </p>
        {fileError && (
          <p id="imageFile-error" role="alert" className={styles.error}>
            {fileError}
          </p>
        )}
        {previewUrl && (
          <button
            className={`${styles.imageContainer} ${styles.singleTile} ${source === 'file' ? styles.selected : ''}`}
            onClick={() => setSource('file')}
            aria-pressed={source === 'file'}
            type="button"
          >
            <Image
              src={previewUrl}
              alt="Uploaded image"
              fill
              sizes="200px"
              className={styles.image}
              unoptimized
            />
          </button>
        )}
      </div>
    </div>
  );
}
