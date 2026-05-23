import { useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Button } from '@/components/ui/button';
import { ImagePlus, X } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
}

// Downscale + compress a base64 data URL to keep IndexedDB lean.
async function compressImage(dataUrl: string, maxDim = 600, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas not supported'));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = dataUrl;
  });
}

export function CoverArtPicker({ value, onChange }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pick = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const photo = await Camera.getPhoto({
          source: CameraSource.Photos,
          resultType: CameraResultType.Base64,
          quality: 80,
          width: 800,
          allowEditing: false,
        });
        if (!photo.base64String) return;
        const dataUrl = `data:image/${photo.format || 'jpeg'};base64,${photo.base64String}`;
        const compressed = await compressImage(dataUrl);
        onChange(compressed);
      } else {
        fileInputRef.current?.click();
      }
    } catch (err: any) {
      if (err?.message?.toLowerCase().includes('cancel')) return;
      toast.error(err?.message || 'Could not pick image');
    }
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Pick an image file');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const compressed = await compressImage(reader.result as string);
        onChange(compressed);
      } catch (err: any) {
        toast.error(err?.message || 'Could not load image');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2">
      {value ? (
        <div className="relative w-full overflow-hidden rounded-xl bg-secondary/40">
          <img
            src={value}
            alt="Cover art"
            className="block w-full max-h-56 object-cover"
          />
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-background/90 text-foreground shadow-md hover:bg-background"
            aria-label="Remove cover art"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={pick}
            className="absolute bottom-2 right-2 rounded-full bg-background/90 px-3 py-1 text-[11px] font-semibold shadow-md hover:bg-background"
          >
            Replace
          </button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={pick}
          className="w-full justify-start gap-2 bg-card border-0 shadow-sm"
        >
          <ImagePlus className="h-4 w-4 text-primary" />
          Add cover art from gallery
        </Button>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onFileChange}
      />
    </div>
  );
}
